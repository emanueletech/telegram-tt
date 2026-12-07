import type { ApiChat } from '../api/types';
import type { GlobalState } from './types';
import { MAIN_THREAD_ID } from '../api/types';

import {
  buildDemoMessages, buildDemoUser, DEMO_ADMIN_RIGHTS, DEMO_CHANNEL_ID, DEMO_CO_ADMIN_ID, DEMO_CURRENT_USER_ID,
  seedDemoDrafts,
} from '../util/featurePreview/demo';
import { updateThreadInfo, updateThreadReadState } from './reducers/threads';
import {
  addChatMessagesById, addChats, addUsers, replaceChatListIds, updateChatFullInfo, updateListedIds,
} from './reducers';

const HOUR = 3600;

/** Fills the state with the sample channel of the offline demo, see `util/featurePreview/demo` */
export function buildFeaturePreviewDemoGlobal<T extends GlobalState>(global: T): T {
  const now = Math.floor(Date.now() / 1000);

  global = {
    ...global,
    currentUserId: DEMO_CURRENT_USER_ID,
    connectionState: 'connectionStateReady',
    isSynced: true,
    isSyncing: false,
    auth: {
      ...global.auth,
      state: 'authorizationStateReady',
    },
  };

  global = addUsers(global, {
    [DEMO_CURRENT_USER_ID]: buildDemoUser(DEMO_CURRENT_USER_ID, 'Emanuele', 'Esposito', true),
    [DEMO_CO_ADMIN_ID]: buildDemoUser(DEMO_CO_ADMIN_ID, 'Alex', 'Bianchi'),
  });

  const channel: ApiChat = {
    id: DEMO_CHANNEL_ID,
    type: 'chatTypeChannel',
    title: 'Emanuele Tech',
    membersCount: 12840,
    isOwner: true,
    adminRights: DEMO_ADMIN_RIGHTS,
    usernames: [{ username: 'emanuele_tech_demo', isActive: true, isEditable: true }],
    hasUsername: true,
    creationDate: now - 400 * 24 * HOUR,
    color: { type: 'regular', color: 5 },
  };
  global = addChats(global, { [DEMO_CHANNEL_ID]: channel });
  global = replaceChatListIds(global, 'active', [DEMO_CHANNEL_ID]);
  global = {
    ...global,
    chats: {
      ...global.chats,
      isFullyLoaded: { ...global.chats.isFullyLoaded, active: true, archived: true },
    },
  };

  global = updateChatFullInfo(global, DEMO_CHANNEL_ID, {
    about: '3D printing, digital innovations and AI, electric vehicles.',
    canViewStatistics: true,
    statisticsDcId: 2,
    adminMembersById: {
      [DEMO_CURRENT_USER_ID]: { userId: DEMO_CURRENT_USER_ID, isOwner: true, adminRights: DEMO_ADMIN_RIGHTS },
      [DEMO_CO_ADMIN_ID]: {
        userId: DEMO_CO_ADMIN_ID, isAdmin: true, adminRights: DEMO_ADMIN_RIGHTS, promotedByUserId: DEMO_CURRENT_USER_ID,
      },
    },
  });

  const messages = buildDemoMessages(now);
  global = addChatMessagesById(global, DEMO_CHANNEL_ID, Object.fromEntries(messages.map((m) => [m.id, m])));
  const lastMessageId = messages[messages.length - 1].id;
  global = updateThreadInfo(global, {
    isCommentsInfo: false,
    chatId: DEMO_CHANNEL_ID,
    threadId: MAIN_THREAD_ID,
    messagesCount: messages.length,
    lastMessageId,
  });
  global = updateThreadReadState(global, DEMO_CHANNEL_ID, MAIN_THREAD_ID, {
    lastReadInboxMessageId: lastMessageId,
    lastReadOutboxMessageId: lastMessageId,
  });
  global = updateListedIds(global, DEMO_CHANNEL_ID, MAIN_THREAD_ID, messages.map(({ id }) => id));
  global = {
    ...global,
    chats: {
      ...global.chats,
      lastMessageIds: {
        ...global.chats.lastMessageIds,
        all: { ...global.chats.lastMessageIds.all, [DEMO_CHANNEL_ID]: lastMessageId },
      },
    },
  };

  seedDemoDrafts(now);

  return global;
}
