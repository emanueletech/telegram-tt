import type {
  ApiChannelDraft, ApiChatAdminRights, ApiMessage, ApiMessageEntity, ApiUpdate, ApiUser, StatisticsGraph,
} from '../../api/types';
import { ApiMessageEntityTypes } from '../../api/types';

import { IS_FEATURE_PREVIEW } from '../../config';

/**
 * Offline demo of the proposed features: `?demo` in a `FEATURE_PREVIEW=1` build replaces the connection to Telegram
 * with a sample channel, so reviewers can try link click statistics and shared drafts without an account.
 */
export const IS_FEATURE_PREVIEW_DEMO = IS_FEATURE_PREVIEW
  && typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('demo');

const DRAFTS_STORAGE_KEY = 'tt-preview-channel-drafts';
export const DEMO_CURRENT_USER_ID = '7001';
export const DEMO_CO_ADMIN_ID = '7002';
export const DEMO_CHANNEL_ID = '-1007000000001';
const HOUR = 3600;

export const DEMO_ADMIN_RIGHTS: ApiChatAdminRights = {
  changeInfo: true,
  postMessages: true,
  editMessages: true,
  deleteMessages: true,
  inviteUsers: true,
  pinMessages: true,
  addAdmins: true,
  manageCall: true,
};

let lastSentMessageId = 200;

/** Answers API calls in the demo: the sample channel loads, posts publish, everything else has no data */
export function getFeaturePreviewDemoApiResponse(
  fnName: string, args: unknown[], onUpdate: (update: ApiUpdate) => void,
): unknown {
  switch (fnName) {
    case 'sendMessage': {
      const {
        chat, text, entities, scheduledAt,
      } = (args[0] || {}) as {
        chat?: { id: string }; text?: string; entities?: ApiMessageEntity[]; scheduledAt?: number;
      };
      if (chat?.id !== DEMO_CHANNEL_ID || !text || scheduledAt) return undefined;

      const id = ++lastSentMessageId;
      onUpdate({
        '@type': 'newMessage',
        chatId: DEMO_CHANNEL_ID,
        id,
        message: {
          id,
          chatId: DEMO_CHANNEL_ID,
          senderId: DEMO_CHANNEL_ID,
          date: Math.floor(Date.now() / 1000),
          isOutgoing: true,
          content: { text: { text, entities: entities?.length ? entities : findUrlEntities(text) } },
          viewsCount: 1,
        },
      });
      return undefined;
    }
    case 'fetchMessageStatistics': {
      const { messageId } = (args[0] || {}) as { messageId?: number };
      const message = buildDemoMessages(Math.floor(Date.now() / 1000)).find(({ id }) => id === messageId);
      return message ? { viewsGraph: buildViewsGraph(message) } : {};
    }
    case 'fetchMessages': {
      const { chat } = (args[0] || {}) as { chat?: { id: string } };
      if (chat?.id !== DEMO_CHANNEL_ID) return undefined;
      const messages = buildDemoMessages(Math.floor(Date.now() / 1000));
      return {
        messages, users: [], chats: [], count: messages.length, topics: [],
      };
    }
    case 'fetchMessagePublicForwards':
      return { forwards: [], count: 0 };
    default:
      return undefined;
  }
}

export function buildDemoUser(id: string, firstName: string, lastName: string, isSelf?: boolean): ApiUser {
  return {
    id,
    isMin: false,
    isSelf: isSelf || undefined,
    type: 'userTypeRegular',
    color: { type: 'regular', color: Number(id) % 7 },
    firstName,
    lastName,
    phoneNumber: '',
    noStatus: true,
  };
}

type DemoPost = {
  hoursAgo: number;
  text: string;
  links?: { label: string; url: string }[];
  button?: { text: string; url: string };
  views: number;
};

const POSTS: DemoPost[] = [
  {
    hoursAgo: 70,
    text: 'New print profile for PETG is live: faster first layers and cleaner bridges. '
      + 'Settings and test model inside.',
    links: [{ label: 'Download the profile', url: 'https://makerworld.com/en/models/petg-profile-demo' }],
    views: 4210,
  },
  {
    hoursAgo: 46,
    text: 'I asked three AI models to design the same desk organizer. Full comparison in the video, files are free.',
    links: [
      { label: 'Watch the video', url: 'https://youtube.com/watch?v=demo-ai-design' },
      { label: 'Get the files', url: 'https://makerworld.com/en/models/desk-organizer-demo' },
    ],
    views: 6875,
  },
  {
    hoursAgo: 20,
    text: 'Winter range test of the Model Y Juniper: 400 km at 2 °C, charging stops and real consumption. '
      + 'Full article and data sheet below.',
    links: [
      { label: 'Read the article', url: 'https://teslers.it/winter-range-test-demo' },
      { label: 'data sheet', url: 'https://docs.google.com/spreadsheets/d/demo-range-data' },
    ],
    button: { text: '🔌 Charging map', url: 'https://teslers.it/charging-map-demo' },
    views: 9120,
  },
  {
    hoursAgo: 5,
    text: 'Giveaway! A spool of every color in the new silk PLA line goes to three of you. Rules in the form.',
    links: [{ label: 'Join here', url: 'https://forms.gle/demo-giveaway' }],
    views: 3480,
  },
];

export function buildDemoMessages(now: number): ApiMessage[] {
  return POSTS.map((post, index) => {
    const id = 101 + index;
    let text = post.text;
    const entities: ApiMessageEntity[] = [];

    post.links?.forEach(({ label, url }) => {
      text += `\n\n${label}: `;
      const offset = text.length;
      const shown = url.replace(/^https:\/\//, '');
      text += shown;
      entities.push({ type: ApiMessageEntityTypes.Url, offset, length: shown.length });
    });

    return {
      id,
      chatId: DEMO_CHANNEL_ID,
      senderId: DEMO_CHANNEL_ID,
      date: Math.floor((now - post.hoursAgo * HOUR) / 60) * 60,
      isOutgoing: true,
      content: { text: { text, entities } },
      viewsCount: post.views,
      forwardsCount: Math.round(post.views * 0.012),
      inlineButtons: post.button
        ? [[{ text: post.button.text, action: { type: 'url' as const, url: post.button.url } }]]
        : undefined,
    } satisfies ApiMessage;
  });
}

function buildViewsGraph(message: ApiMessage): StatisticsGraph {
  const startMs = Math.floor(message.date / HOUR) * HOUR * 1000;
  const hours = Math.max(2, Math.min(48, Math.floor((Date.now() - startMs) / 3600000) + 1));
  const labels = Array.from({ length: hours }, (_, hour) => startMs + hour * 3600000);
  const views = message.viewsCount || 0;
  const weights = labels.map((_, hour) => Math.exp(-hour / 6) + 0.03);
  const total = weights.reduce((sum, weight) => sum + weight, 0);

  return {
    graphType: 'graph',
    type: 'line',
    labels,
    labelFormatter: 'statsFormat(\'hour\')',
    tooltipFormatter: 'statsFormat(\'hour\')',
    withMinimap: true,
    datasets: [
      {
        name: 'Views', color: '#3497ED', values: weights.map((weight) => Math.round((weight / total) * views)),
      },
      {
        name: 'Shares',
        color: '#F5BD25',
        values: weights.map((weight) => Math.round((weight / total) * (message.forwardsCount || 0))),
      },
    ],
    minimapRange: [0, 1],
    labelFromIndex: 0,
    labelToIndex: labels.length - 1,
  };
}

export function seedDemoDrafts(now: number) {
  try {
    if (localStorage.getItem(DRAFTS_STORAGE_KEY)) return;

    const drafts: ApiChannelDraft[] = [
      {
        id: 'demo-draft-1',
        chatId: DEMO_CHANNEL_ID,
        authorId: DEMO_CO_ADMIN_ID,
        lastEditorId: DEMO_CO_ADMIN_ID,
        text: {
          text: 'Black Friday picks for makers 🛠️\n\nThe five upgrades I would buy again for any FDM printer, '
            + 'from hardened nozzles to a dry box. Full list: https://teslers.it/black-friday-makers-demo',
        },
        state: 'ready',
        date: now - 26 * HOUR,
        editDate: now - 3 * HOUR,
        comments: [
          {
            id: 'demo-comment-1',
            authorId: DEMO_CO_ADMIN_ID,
            text: 'Ready from my side. Can you check the prices before 18:00?',
            date: now - 3 * HOUR,
          },
          {
            id: 'demo-comment-2',
            authorId: DEMO_CURRENT_USER_ID,
            text: 'Prices checked. Let\'s move the dry box to the top, it sold out last time.',
            date: now - 2 * HOUR,
          },
        ],
      },
      {
        id: 'demo-draft-2',
        chatId: DEMO_CHANNEL_ID,
        authorId: DEMO_CURRENT_USER_ID,
        lastEditorId: DEMO_CURRENT_USER_ID,
        text: { text: 'Teaser: the new AI slicer assistant is coming next week. Guess what it does?' },
        state: 'inProgress',
        date: now - 50 * 60,
        editDate: now - 40 * 60,
        comments: [],
      },
    ];

    localStorage.setItem(DRAFTS_STORAGE_KEY, JSON.stringify({ [DEMO_CHANNEL_ID]: drafts }));
  } catch {
    // The demo still works without seeded drafts
  }
}

// The server finds links in the text of a sent post; the demo does the same for published drafts
function findUrlEntities(text: string): ApiMessageEntity[] {
  return [...text.matchAll(/https?:\/\/\S+/g)].map((match) => ({
    type: ApiMessageEntityTypes.Url,
    offset: match.index,
    length: match[0].length,
  }));
}
