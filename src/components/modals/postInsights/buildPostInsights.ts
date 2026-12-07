import type {
  ApiMessage, ApiPostLinkClicks, ApiWebPage, StatisticsGraph,
} from '../../../api/types';

import { simulatePostLinkClicks, simulatePostLinkClickTotals } from '../../../util/featurePreview/linkClicks';

export type PostInsights = {
  views: number;
  linkClicks: ApiPostLinkClicks;
  graph: StatisticsGraph;
  // Average link clicks of the other posts with links, as the channel statistics would report it
  averageClicks?: number;
  topPosts: { message: ApiMessage; clicks: number }[];
};

const TOP_POSTS_COUNT = 5;

/**
 * Gathers what the proposed post insights show. Link clicks come from the preview stand-in until the server reports
 * them in `stats.messageStats` and in the recent posts of `stats.broadcastStats`.
 */
export function buildPostInsights(
  message: ApiMessage,
  channelMessages: ApiMessage[],
  getWebPage: (message: ApiMessage) => ApiWebPage | undefined,
): PostInsights | undefined {
  const getWebPageUrl = (item: ApiMessage) => {
    const webPage = getWebPage(item);
    return webPage?.webpageType === 'full' ? webPage.url : undefined;
  };

  const simulated = simulatePostLinkClicks(message, message.viewsCount, getWebPageUrl(message));
  if (!simulated) return undefined;

  const ranked = channelMessages
    .filter((item) => !item.isScheduled && item.viewsCount)
    .map((item) => ({
      message: item,
      clicks: simulatePostLinkClickTotals(item, item.viewsCount, getWebPageUrl(item))?.clicks,
    }))
    .filter((item): item is { message: ApiMessage; clicks: number } => item.clicks !== undefined)
    .sort((a, b) => b.clicks - a.clicks);

  const others = ranked.filter((item) => item.message.id !== message.id);
  const averageClicks = others.length
    ? others.reduce((sum, item) => sum + item.clicks, 0) / others.length
    : undefined;

  return {
    views: message.viewsCount || 0,
    linkClicks: simulated.linkClicks,
    graph: simulated.linkClicksGraph,
    averageClicks,
    topPosts: ranked.slice(0, TOP_POSTS_COUNT),
  };
}
