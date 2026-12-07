import type { ApiAttachment, ApiChannelDraft } from '../../../api/types';
import type { ActionReturnType, GlobalState } from '../../types';
import { MAIN_THREAD_ID } from '../../../api/types';

import { IS_FEATURE_PREVIEW } from '../../../config';
import { getCurrentTabId } from '../../../util/establishMultitabRole';
import * as previewServer from '../../../util/featurePreview/channelDrafts';
import { addActionHandler } from '../../index';
import { updateTabState } from '../../reducers/tabs';
import { selectTabState } from '../../selectors';

// The channel workspace is a proposed feature: until the server supports it, these actions work only in preview
// builds, against the stand-in in `util/featurePreview/channelDrafts`

addActionHandler('openChannelWorkspace', (global, actions, payload): ActionReturnType => {
  const { chatId, view = 'board', tabId = getCurrentTabId() } = payload;
  actions.loadChannelDrafts({ chatId });
  actions.loadScheduledHistory({ chatId });
  return updateTabState(global, { channelWorkspace: { chatId, view } }, tabId);
});

addActionHandler('closeChannelWorkspace', (global, actions, payload): ActionReturnType => {
  const { tabId = getCurrentTabId() } = payload || {};
  return updateTabState(global, { channelWorkspace: undefined }, tabId);
});

addActionHandler('setChannelWorkspaceView', (global, actions, payload): ActionReturnType => {
  const { view, tabId = getCurrentTabId() } = payload;
  const workspace = selectTabState(global, tabId).channelWorkspace;
  if (!workspace) return undefined;
  return updateTabState(global, { channelWorkspace: { ...workspace, view } }, tabId);
});

addActionHandler('openChannelDraft', (global, actions, payload): ActionReturnType => {
  const { draftId, isNew, tabId = getCurrentTabId() } = payload;
  const workspace = selectTabState(global, tabId).channelWorkspace;
  if (!workspace) return undefined;
  return updateTabState(global, {
    channelWorkspace: { ...workspace, openedDraftId: draftId, isCreatingDraft: isNew || undefined },
  }, tabId);
});

addActionHandler('closeChannelDraft', (global, actions, payload): ActionReturnType => {
  const { tabId = getCurrentTabId() } = payload || {};
  const workspace = selectTabState(global, tabId).channelWorkspace;
  if (!workspace) return undefined;
  return updateTabState(global, {
    channelWorkspace: { ...workspace, openedDraftId: undefined, isCreatingDraft: undefined },
  }, tabId);
});

addActionHandler('loadChannelDrafts', (global, actions, payload): ActionReturnType => {
  if (!IS_FEATURE_PREVIEW) return undefined;

  const { chatId } = payload;
  return refreshDrafts(global, chatId);
});

addActionHandler('saveChannelDraft', (global, actions, payload): ActionReturnType => {
  const { currentUserId } = global;
  if (!IS_FEATURE_PREVIEW || !currentUserId) return undefined;

  const {
    chatId, draftId, text, media, tabId = getCurrentTabId(),
  } = payload;
  const draft = previewServer.saveChannelDraft({
    chatId, draftId, text, media, editorId: currentUserId,
  });

  global = refreshDrafts(global, chatId);
  const workspace = selectTabState(global, tabId).channelWorkspace;
  if (!draft || !workspace || draftId) return global;

  return updateTabState(global, {
    channelWorkspace: { ...workspace, openedDraftId: draft.id, isCreatingDraft: undefined },
  }, tabId);
});

addActionHandler('restoreChannelDraftVersion', (global, actions, payload): ActionReturnType => {
  const { currentUserId } = global;
  if (!IS_FEATURE_PREVIEW || !currentUserId) return undefined;

  const { chatId, draftId, versionId } = payload;
  previewServer.restoreChannelDraftVersion(chatId, draftId, versionId, currentUserId);
  return refreshDrafts(global, chatId);
});

addActionHandler('setChannelDraftState', (global, actions, payload): ActionReturnType => {
  if (!IS_FEATURE_PREVIEW) return undefined;

  const { chatId, draftId, state } = payload;
  previewServer.setChannelDraftState(chatId, draftId, state);
  return refreshDrafts(global, chatId);
});

addActionHandler('setChannelDraftPlannedAt', (global, actions, payload): ActionReturnType => {
  if (!IS_FEATURE_PREVIEW) return undefined;

  const { chatId, draftId, plannedAt } = payload;
  previewServer.setChannelDraftPlannedAt(chatId, draftId, plannedAt);
  return refreshDrafts(global, chatId);
});

addActionHandler('deleteChannelDraft', (global, actions, payload): ActionReturnType => {
  if (!IS_FEATURE_PREVIEW) return undefined;

  const { chatId, draftId } = payload;
  previewServer.deleteChannelDraft(chatId, draftId);
  return refreshDrafts(global, chatId);
});

addActionHandler('addChannelDraftComment', (global, actions, payload): ActionReturnType => {
  const { currentUserId } = global;
  if (!IS_FEATURE_PREVIEW || !currentUserId) return undefined;

  const {
    chatId, draftId, text, quote, mentionedIds,
  } = payload;
  previewServer.addChannelDraftComment({
    chatId, draftId, text, quote, mentionedIds, authorId: currentUserId,
  });
  return refreshDrafts(global, chatId);
});

addActionHandler('toggleChannelDraftCommentResolved', (global, actions, payload): ActionReturnType => {
  if (!IS_FEATURE_PREVIEW) return undefined;

  const { chatId, draftId, commentId } = payload;
  previewServer.toggleChannelDraftCommentResolved(chatId, draftId, commentId);
  return refreshDrafts(global, chatId);
});

addActionHandler('publishChannelDraft', async (global, actions, payload): Promise<void> => {
  const {
    chatId, draftId, scheduledAt, tabId = getCurrentTabId(),
  } = payload;
  const draft = global.channelDrafts.byChatId[chatId]?.find(({ id }) => id === draftId);
  if (!draft) return;

  const attachments = await Promise.all(draft.media.map(buildAttachment));

  actions.sendMessage({
    messageList: { chatId, threadId: MAIN_THREAD_ID, type: 'thread' },
    text: draft.text.text,
    entities: draft.text.entities,
    attachments: attachments.length ? attachments : undefined,
    shouldGroupMessages: true,
    scheduledAt,
    tabId,
  });
  actions.deleteChannelDraft({ chatId, draftId });
  actions.closeChannelDraft({ tabId });
  actions.showNotification({
    message: { key: scheduledAt ? 'ChannelDraftScheduled' : 'ChannelDraftPublished' },
    tabId,
  });

  if (scheduledAt) actions.loadScheduledHistory({ chatId });
});

async function buildAttachment({
  url, mimeType, width, height, id, type,
}: ApiChannelDraft['media'][number]): Promise<ApiAttachment> {
  const blob = await fetch(url).then((response) => response.blob());
  const blobUrl = URL.createObjectURL(blob);
  return {
    blob,
    blobUrl,
    uniqueId: `${id}-${Date.now()}`,
    filename: `${id}.${type === 'video' ? 'mp4' : 'jpg'}`,
    mimeType,
    size: blob.size,
    quick: { width, height },
  };
}

function refreshDrafts<T extends GlobalState>(global: T, chatId: string): T {
  const drafts: ApiChannelDraft[] = [...previewServer.fetchChannelDrafts(chatId)]
    .sort((a, b) => b.editDate - a.editDate);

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
