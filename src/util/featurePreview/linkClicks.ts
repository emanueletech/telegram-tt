import type {
  ApiMessage, ApiPostLinkClicks, ApiPostLinkClicksItem, StatisticsGraph,
} from '../../api/types';
import { ApiMessageEntityTypes } from '../../api/types';

import { getDemoLinkClicks } from './demo';

const GRAPH_HOURS = 48;
const MAX_GRAPH_DATASETS = 3;
const GRAPH_COLORS = ['#3497ED', '#F5BD25', '#58C26B', '#E86B5C'];
const UNIQUE_CLICKS_SHARE = 0.82;

/**
 * Collects the links a reader can open from a post, in reading order: links in the text, the link preview and URL
 * buttons. These are the links the proposed `stats.messageStats.link_clicks` field reports on.
 */
export function getPostLinks(message: ApiMessage, webPageUrl?: string) {
  const urls: string[] = [];
  const text = message.content.text;

  text?.entities?.forEach((entity) => {
    if (entity.type === ApiMessageEntityTypes.TextUrl) {
      urls.push(entity.url);
    } else if (entity.type === ApiMessageEntityTypes.Url) {
      urls.push(text.text.substring(entity.offset, entity.offset + entity.length));
    }
  });

  if (webPageUrl) urls.push(webPageUrl);

  message.inlineButtons?.flat().forEach(({ action }) => {
    if (action.type === 'url') urls.push(action.url);
  });

  const seen = new Set<string>();
  return urls.filter((url) => {
    const key = normalizeUrl(url);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/**
 * Builds stable placeholder link click statistics for a post, so the proposed UI can be reviewed before the server
 * reports real ones. Enabled only with `FEATURE_PREVIEW=1`.
 */
export function simulatePostLinkClicks(
  message: ApiMessage, viewsCount: number | undefined, webPageUrl?: string,
): { linkClicks: ApiPostLinkClicks; linkClicksGraph: StatisticsGraph } | undefined {
  const linkClicks = simulatePostLinkClickTotals(message, viewsCount, webPageUrl);
  if (!linkClicks) return undefined;

  const random = createRandom(`${message.chatId}:${message.id}:graph`);
  return {
    linkClicks,
    linkClicksGraph: buildClicksGraph(message.date, linkClicks.links, random),
  };
}

/** The totals alone, cheap enough to show on every post of the message list */
export function simulatePostLinkClickTotals(
  message: ApiMessage, viewsCount: number | undefined, webPageUrl?: string,
): ApiPostLinkClicks | undefined {
  const urls = getPostLinks(message, webPageUrl);
  if (!urls.length) return undefined;

  const random = createRandom(`${message.chatId}:${message.id}`);
  const views = Math.max(viewsCount || 0, 120);
  // The first link of a post draws most clicks, the following ones fewer
  const links: ApiPostLinkClicksItem[] = urls.map((url, index) => {
    const clickThroughRate = (0.03 + random() * 0.05) / (1 + index * 0.9);
    // Clicks made in the offline demo are added, so the numbers react to the reviewer
    return { url, clicks: Math.max(1, Math.round(views * clickThroughRate)) + getDemoLinkClicks(url) };
  }).sort((a, b) => b.clicks - a.clicks);

  const clicks = links.reduce((sum, { clicks: linkClicks }) => sum + linkClicks, 0);
  // Shared posts bring clicks from other chats in proportion to how often they were forwarded
  const forwardShare = Math.min(0.45, 0.12 + ((message.forwardsCount || 0) / views) * 12 + random() * 0.08);

  return {
    clicks,
    uniqueClicks: Math.round(clicks * UNIQUE_CLICKS_SHARE),
    clicksFromForwards: Math.round(clicks * forwardShare),
    links,
  };
}

export function getUrlHost(url: string) {
  try {
    return new URL(withProtocol(url)).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

export function getUrlDisplayPath(url: string) {
  try {
    const { hostname, pathname, search } = new URL(withProtocol(url));
    const path = `${pathname === '/' ? '' : pathname}${search}`;
    return `${hostname.replace(/^www\./, '')}${path}`;
  } catch {
    return url;
  }
}

function buildClicksGraph(
  postDate: number, links: ApiPostLinkClicksItem[], random: () => number,
): StatisticsGraph {
  const startMs = Math.floor(postDate / 3600) * 3600 * 1000;
  const elapsedHours = Math.floor((Date.now() - startMs) / 3600000) + 1;
  const hours = Math.max(2, Math.min(GRAPH_HOURS, elapsedHours));
  const labels = Array.from({ length: hours }, (_, hour) => startMs + hour * 3600000);

  // Clicks follow views: a peak in the first hours after posting, then a long tail with a daily rhythm
  const weights = labels.map((label, hour) => {
    const hourOfDay = new Date(label).getHours();
    const daily = hourOfDay < 7 ? 0.35 : 1;
    return Math.exp(-hour / 7) * daily * (0.75 + random() * 0.5) + 0.02;
  });
  const totalWeight = weights.reduce((sum, weight) => sum + weight, 0);

  const shown = links.slice(0, MAX_GRAPH_DATASETS);
  const rest = links.slice(MAX_GRAPH_DATASETS);
  const hosts = shown.map(({ url }) => getUrlHost(url));
  // Links to one site are told apart by their path
  const series = shown.map(({ url, clicks }, index) => ({
    name: hosts.indexOf(hosts[index]) !== hosts.lastIndexOf(hosts[index]) ? getUrlDisplayPath(url) : hosts[index],
    clicks,
  }));
  if (rest.length) {
    series.push({ name: `+${rest.length}`, clicks: rest.reduce((sum, { clicks }) => sum + clicks, 0) });
  }

  return {
    graphType: 'graph',
    type: 'line',
    labels,
    labelFormatter: 'statsFormat(\'hour\')',
    tooltipFormatter: 'statsFormat(\'hour\')',
    withMinimap: true,
    datasets: series.map(({ name, clicks }, index) => ({
      name,
      color: GRAPH_COLORS[index % GRAPH_COLORS.length],
      values: spreadClicks(clicks, weights, totalWeight),
    })),
    minimapRange: [0, 1],
    labelFromIndex: 0,
    labelToIndex: labels.length - 1,
  };
}

// Splits a total across the hours so that the hourly values add up to it exactly
function spreadClicks(total: number, weights: number[], totalWeight: number) {
  let assigned = 0;
  let accumulated = 0;

  return weights.map((weight) => {
    accumulated += weight;
    const target = Math.round((accumulated / totalWeight) * total);
    const value = target - assigned;
    assigned = target;
    return value;
  });
}

function normalizeUrl(url: string) {
  return withProtocol(url).replace(/\/$/, '').toLowerCase();
}

function withProtocol(url: string) {
  return /^[a-z][a-z\d+.-]*:/i.test(url) ? url : `https://${url}`;
}

function createRandom(seed: string) {
  let state = 0;
  for (let i = 0; i < seed.length; i++) {
    state = Math.imul(state ^ seed.charCodeAt(i), 2654435761);
  }

  return () => {
    state = Math.imul(state + 0x6D2B79F5, 1) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
