import type {
  ApiAttachment, ApiChannelDraft, ApiChannelDraftMedia, ApiChatAdminRights, ApiMessage, ApiMessageEntity, ApiUpdate,
  ApiUser, StatisticsGraph,
} from '../../api/types';
import { ApiMessageEntityTypes } from '../../api/types';

import { IS_FEATURE_PREVIEW_DEMO } from '../../config';
import { CHANNEL_DRAFTS_STORAGE_KEY as DRAFTS_STORAGE_KEY } from './channelDrafts';

/**
 * Offline demo of the proposed features: `?demo` in a `FEATURE_PREVIEW=1` build replaces the connection to Telegram
 * with a sample channel, so reviewers can try link click statistics and shared drafts without an account.
 */
export { IS_FEATURE_PREVIEW_DEMO };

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

const demoLinkClicks: Record<string, number> = {};

function getLinkKey(url: string) {
  return url.replace(/^https?:\/\//, '').replace(/\/$/, '');
}

/** The sample posts link to pages that don't exist: in the demo they are counted instead of opened */
export function isDemoSampleUrl(url: string) {
  return /demo/i.test(getLinkKey(url));
}

export function recordDemoLinkClick(url: string) {
  const key = getLinkKey(url);
  demoLinkClicks[key] = (demoLinkClicks[key] || 0) + 1;
}

export function getDemoLinkClicks(url: string) {
  return demoLinkClicks[getLinkKey(url)] || 0;
}

/** Answers API calls in the demo: the sample channel loads, posts publish, everything else has no data */
export function getFeaturePreviewDemoApiResponse(
  fnName: string, args: unknown[], onUpdate: (update: ApiUpdate) => void,
): unknown {
  switch (fnName) {
    case 'sendMessage': {
      const {
        chat, text, entities, scheduledAt, attachment, groupedId,
      } = (args[0] || {}) as {
        chat?: { id: string };
        text?: string;
        entities?: ApiMessageEntity[];
        scheduledAt?: number;
        attachment?: ApiAttachment;
        groupedId?: string;
      };
      if (chat?.id !== DEMO_CHANNEL_ID || (!text && !attachment)) return undefined;

      const id = ++lastSentMessageId;
      const message: ApiMessage = {
        id,
        chatId: DEMO_CHANNEL_ID,
        senderId: DEMO_CHANNEL_ID,
        date: scheduledAt || Math.floor(Date.now() / 1000),
        isOutgoing: true,
        isScheduled: scheduledAt ? true : undefined,
        groupedId,
        content: {
          text: text ? { text, entities: entities?.length ? entities : findUrlEntities(text) } : undefined,
          ...buildDemoMedia(id, attachment),
        },
        viewsCount: scheduledAt ? undefined : 1,
      };

      if (scheduledAt) {
        getDemoScheduledMessages().push(message);
        onUpdate({ '@type': 'newScheduledMessage', chatId: DEMO_CHANNEL_ID, id, message });
      } else {
        onUpdate({ '@type': 'newMessage', chatId: DEMO_CHANNEL_ID, id, message });
      }
      return undefined;
    }
    case 'fetchScheduledHistory': {
      const { chat } = (args[0] || {}) as { chat?: { id: string } };
      return chat?.id === DEMO_CHANNEL_ID ? { messages: getDemoScheduledMessages() } : undefined;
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

const DEMO_MEDIA: Record<string, ApiChannelDraftMedia> = {
  blackFriday: demoPhoto('black-friday', 1280, 720),
  dryBox: demoPhoto('dry-box', 1080, 1080),
  nozzle: demoPhoto('nozzle', 1080, 1080),
  aiSlicer: demoPhoto('ai-slicer', 1280, 720),
};

function demoPhoto(name: string, width: number, height: number): ApiChannelDraftMedia {
  return {
    id: `demo-${name}`,
    type: 'photo',
    url: `./feature-preview/${name}.jpg`,
    mimeType: 'image/jpeg',
    width,
    height,
  };
}

const BLACK_FRIDAY_V1 = 'Black Friday picks for makers\n\n'
  + 'The upgrades I would buy again for any FDM printer:\n'
  + '1. Hardened steel nozzle — €29\n'
  + '2. PEI sheet — €35\n'
  + '3. Dry box\n\n'
  + 'Full list with links: https://teslers.it/black-friday-makers-demo';
const BLACK_FRIDAY_V2 = BLACK_FRIDAY_V1.replace('€29', '€24');
const BLACK_FRIDAY_V3 = BLACK_FRIDAY_V2
  .replace('3. Dry box', '3. Dry box — it sold out last time, grab it early')
  .replace('€35', '€31');

const POLL_V1 = 'Winter tyres on the Model Y: worth it in Rome?\n\nTell us in the poll, results on Friday.';
const POLL_V2 = 'Winter tyres on the Model Y: are they worth it in central Italy?\n\n'
  + 'Vote in the poll, I share the results and my test numbers on Friday.';

export function seedDemoDrafts(now: number) {
  try {
    if (localStorage.getItem(DRAFTS_STORAGE_KEY)) return;

    const inDays = (days: number, hour: number, minute = 0) => {
      const date = new Date();
      date.setDate(date.getDate() + days);
      date.setHours(hour, minute, 0, 0);
      return Math.round(date.getTime() / 1000);
    };
    const { blackFriday, dryBox, nozzle, aiSlicer } = DEMO_MEDIA;

    const drafts: ApiChannelDraft[] = [
      {
        id: 'demo-draft-black-friday',
        chatId: DEMO_CHANNEL_ID,
        authorId: DEMO_CO_ADMIN_ID,
        lastEditorId: DEMO_CURRENT_USER_ID,
        text: { text: BLACK_FRIDAY_V3 },
        media: [blackFriday, dryBox, nozzle],
        state: 'ready',
        date: now - 26 * HOUR,
        editDate: now - 2 * HOUR,
        plannedAt: inDays(2, 18),
        versions: [
          {
            id: 'v1',
            editorId: DEMO_CO_ADMIN_ID,
            date: now - 26 * HOUR,
            text: BLACK_FRIDAY_V1,
            mediaIds: [blackFriday.id],
          },
          {
            id: 'v2',
            editorId: DEMO_CO_ADMIN_ID,
            date: now - 3 * HOUR,
            text: BLACK_FRIDAY_V2,
            mediaIds: [blackFriday.id, nozzle.id],
          },
          {
            id: 'v3',
            editorId: DEMO_CURRENT_USER_ID,
            date: now - 2 * HOUR,
            text: BLACK_FRIDAY_V3,
            mediaIds: [blackFriday.id, dryBox.id, nozzle.id],
          },
        ],
        comments: [
          {
            id: 'c1',
            authorId: DEMO_CO_ADMIN_ID,
            text: 'The price dropped this morning, I updated it.',
            quote: 'Hardened steel nozzle — €24',
            date: now - 3 * HOUR,
          },
          {
            id: 'c2',
            authorId: DEMO_CURRENT_USER_ID,
            text: '@Alex I added the dry box photo and a note: it sold out last time.',
            mentionedIds: [DEMO_CO_ADMIN_ID],
            date: now - 2 * HOUR,
          },
          {
            id: 'c3',
            authorId: DEMO_CO_ADMIN_ID,
            text: 'Good call. Ready from my side, planned for Friday evening.',
            quote: 'it sold out last time',
            date: now - 70 * 60,
          },
          {
            id: 'c4',
            authorId: DEMO_CURRENT_USER_ID,
            text: 'Fixed the typo in the title.',
            date: now - 20 * HOUR,
            isResolved: true,
          },
        ],
      },
      {
        id: 'demo-draft-ai-slicer',
        chatId: DEMO_CHANNEL_ID,
        authorId: DEMO_CURRENT_USER_ID,
        lastEditorId: DEMO_CURRENT_USER_ID,
        text: { text: 'Teaser: the new AI slicer assistant is coming next week.\n\nGuess what it does?' },
        media: [aiSlicer],
        state: 'inProgress',
        date: now - 50 * 60,
        editDate: now - 40 * 60,
        versions: [{
          id: 'v1',
          editorId: DEMO_CURRENT_USER_ID,
          date: now - 40 * 60,
          text: 'Teaser: the new AI slicer assistant is coming next week.\n\nGuess what it does?',
          mediaIds: [aiSlicer.id],
        }],
        comments: [],
      },
      {
        id: 'demo-draft-poll',
        chatId: DEMO_CHANNEL_ID,
        authorId: DEMO_CO_ADMIN_ID,
        lastEditorId: DEMO_CURRENT_USER_ID,
        text: { text: POLL_V2 },
        media: [],
        state: 'inProgress',
        date: now - 30 * HOUR,
        editDate: now - 5 * HOUR,
        plannedAt: inDays(4, 9, 30),
        versions: [
          {
            id: 'v1', editorId: DEMO_CO_ADMIN_ID, date: now - 30 * HOUR, text: POLL_V1, mediaIds: [],
          },
          {
            id: 'v2', editorId: DEMO_CURRENT_USER_ID, date: now - 5 * HOUR, text: POLL_V2, mediaIds: [],
          },
        ],
        comments: [{
          id: 'c1',
          authorId: DEMO_CO_ADMIN_ID,
          text: '@Emanuele can you add your range numbers before we post?',
          mentionedIds: [DEMO_CURRENT_USER_ID],
          date: now - 4 * HOUR,
        }],
      },
    ];

    localStorage.setItem(DRAFTS_STORAGE_KEY, JSON.stringify({ [DEMO_CHANNEL_ID]: drafts }));
  } catch {
    // The demo still works without seeded drafts
  }
}

let demoScheduledMessages: ApiMessage[] | undefined;

function getDemoScheduledMessages() {
  if (!demoScheduledMessages) {
    const at = (days: number, hour: number, minute = 0) => {
      const date = new Date();
      date.setDate(date.getDate() + days);
      date.setHours(hour, minute, 0, 0);
      return Math.round(date.getTime() / 1000);
    };
    demoScheduledMessages = [
      { id: 301, text: 'Weekly print: a modular cable organizer, free files inside.', date: at(1, 9) },
      { id: 302, text: 'Live Q&A on Saturday: ask me anything about the Snapmaker U1.', date: at(5, 12, 30) },
    ].map(({ id, text, date }) => ({
      id,
      chatId: DEMO_CHANNEL_ID,
      senderId: DEMO_CHANNEL_ID,
      date,
      isOutgoing: true,
      isScheduled: true,
      content: { text: { text } },
    }));
  }
  return demoScheduledMessages;
}

// The server finds links in the text of a sent post; the demo does the same for published drafts
function findUrlEntities(text: string): ApiMessageEntity[] {
  return [...text.matchAll(/https?:\/\/\S+/g)].map((match) => ({
    type: ApiMessageEntityTypes.Url,
    offset: match.index,
    length: match[0].length,
  }));
}

function buildDemoMedia(id: number, attachment?: ApiAttachment): Partial<ApiMessage['content']> {
  if (!attachment) return {};
  const { width = 1280, height = 720 } = attachment.quick || {};
  if (attachment.mimeType.startsWith('video/')) {
    return {
      video: {
        mediaType: 'video',
        id: `demo-video-${id}`,
        mimeType: attachment.mimeType,
        duration: 0,
        fileName: attachment.filename,
        width,
        height,
        size: attachment.size,
        blobUrl: attachment.blobUrl,
      },
    };
  }
  return {
    photo: {
      mediaType: 'photo',
      id: `demo-photo-${id}`,
      date: Math.floor(Date.now() / 1000),
      sizes: [{ type: 'x', width, height }],
      blobUrl: attachment.blobUrl,
    },
  };
}
