import type { ApiChannelDraft } from '../../../api/types';
import type { ActionReturnType, GlobalState } from '../../types';
import { MAIN_THREAD_ID } from '../../../api/types';

import { IS_FEATURE_PREVIEW } from '../../../config';
import { getCurrentTabId } from '../../../util/establishMultitabRole';
import * as previewServer from '../../../util/featurePreview/channelDrafts';
import { addActionHandler } from '../../index';
import { updateManagement } from '../../reducers';

// Shared channel drafts are a proposed feature: until the server supports them, these actions work only in preview
// builds, against the stand-in in `util/featurePreview/channelDrafts`

addActionHandler('loadChannelDrafts', (global, actions, payload): ActionReturnType => {
  if (!IS_FEATURE_PREVIEW) return undefined;

  const { chatId } = payload;
  return updateChannelDrafts(global, chatId, previewServer.fetchChannelDrafts(chatId));
});

addActionHandler('openChannelDraft', (global, actions, payload): ActionReturnType => {
  const { chatId, draftId, tabId = getCurrentTabId() } = payload;
  return updateManagement(global, chatId, { openedDraftId: draftId }, tabId);
});

addActionHandler('saveChannelDraft', (global, actions, payload): ActionReturnType => {
  const { currentUserId } = global;
  if (!IS_FEATURE_PREVIEW || !currentUserId) return undefined;

  const {
    chatId, draftId, text, state, tabId = getCurrentTabId(),
  } = payload;
  const draft = previewServer.saveChannelDraft({
    chatId, draftId, text, state, editorId: currentUserId,
  });

  global = updateChannelDrafts(global, chatId, previewServer.fetchChannelDrafts(chatId));
  return updateManagement(global, chatId, { openedDraftId: draft.id }, tabId);
});

addActionHandler('deleteChannelDraft', (global, actions, payload): ActionReturnType => {
  if (!IS_FEATURE_PREVIEW) return undefined;

  const { chatId, draftId, tabId = getCurrentTabId() } = payload;
  previewServer.deleteChannelDraft(chatId, draftId);

  global = updateChannelDrafts(global, chatId, previewServer.fetchChannelDrafts(chatId));
  return updateManagement(global, chatId, { openedDraftId: undefined }, tabId);
});

addActionHandler('addChannelDraftComment', (global, actions, payload): ActionReturnType => {
  const { currentUserId } = global;
  if (!IS_FEATURE_PREVIEW || !currentUserId) return undefined;

  const { chatId, draftId, text } = payload;
  previewServer.addChannelDraftComment({
    chatId, draftId, text, authorId: currentUserId,
  });

  return updateChannelDrafts(global, chatId, previewServer.fetchChannelDrafts(chatId));
});

addActionHandler('publishChannelDraft', (global, actions, payload): ActionReturnType => {
  const {
    chatId, draftId, scheduledAt, tabId = getCurrentTabId(),
  } = payload;
  const draft = global.channelDrafts.byChatId[chatId]?.find(({ id }) => id === draftId);
  if (!draft) return;

  actions.sendMessage({
    messageList: { chatId, threadId: MAIN_THREAD_ID, type: 'thread' },
    text: draft.text.text,
    entities: draft.text.entities,
    scheduledAt,
    tabId,
  });
  actions.deleteChannelDraft({ chatId, draftId, tabId });
  actions.showNotification({
    message: { key: scheduledAt ? 'ChannelDraftScheduled' : 'ChannelDraftPublished' },
    tabId,
  });
});

function updateChannelDrafts<T extends GlobalState>(global: T, chatId: string, drafts: ApiChannelDraft[]): T {
  return {
    ...global,
    channelDrafts: {
      byChatId: {
        ...global.channelDrafts.byChatId,
        [chatId]: drafts,
      },
    },
  };
}
