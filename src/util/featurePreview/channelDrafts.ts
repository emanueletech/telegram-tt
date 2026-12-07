import type {
  ApiChannelDraft, ApiChannelDraftComment, ApiChannelDraftMedia, ApiChannelDraftState,
} from '../../api/types';

import { getServerTime } from '../serverTime';

/**
 * Stands in for the server side of the channel workspace while it is a proposal. Each function matches a request
 * described in `docs/proposals/channel-workspace.md`. Drafts are kept in `localStorage`, so they are shared between
 * the tabs of one browser only. Enabled only with `FEATURE_PREVIEW=1`.
 */
export const CHANNEL_DRAFTS_STORAGE_KEY = 'tt-preview-channel-drafts';

type Store = Record<string, ApiChannelDraft[]>;

let memoryStore: Store | undefined;

export function fetchChannelDrafts(chatId: string) {
  return readStore()[chatId] || [];
}

export function saveChannelDraft({
  chatId, draftId, text, media, editorId,
}: {
  chatId: string;
  draftId?: string;
  text: string;
  media: ApiChannelDraftMedia[];
  editorId: string;
}) {
  const now = getServerTime();
  const version = {
    id: generateId(),
    editorId,
    date: now,
    text,
    mediaIds: media.map(({ id }) => id),
  };

  const existing = draftId ? findDraft(readStore(), chatId, draftId) : undefined;
  if (!existing) {
    const draft: ApiChannelDraft = {
      id: generateId(),
      chatId,
      authorId: editorId,
      lastEditorId: editorId,
      text: { text },
      media,
      state: 'inProgress',
      date: now,
      editDate: now,
      comments: [],
      versions: [version],
    };
    return updateDrafts(chatId, (drafts) => [draft, ...drafts]) && draft;
  }

  return updateDraft(chatId, existing.id, (draft) => ({
    ...draft,
    text: { text },
    media,
    lastEditorId: editorId,
    editDate: now,
    versions: [...draft.versions, version],
  }));
}

export function restoreChannelDraftVersion(chatId: string, draftId: string, versionId: string, editorId: string) {
  const draft = findDraft(readStore(), chatId, draftId);
  const version = draft?.versions.find(({ id }) => id === versionId);
  if (!draft || !version) return undefined;

  // Media removed since that version is gone, so a restore brings back what is still known
  const knownMedia = new Map(collectMedia(draft).map((item) => [item.id, item]));
  const media = version.mediaIds.map((id) => knownMedia.get(id)).filter(Boolean);

  return saveChannelDraft({
    chatId, draftId, text: version.text, media, editorId,
  });
}

export function setChannelDraftState(chatId: string, draftId: string, state: ApiChannelDraftState) {
  return updateDraft(chatId, draftId, (draft) => ({ ...draft, state }));
}

export function setChannelDraftPlannedAt(chatId: string, draftId: string, plannedAt?: number) {
  return updateDraft(chatId, draftId, (draft) => ({ ...draft, plannedAt }));
}

export function deleteChannelDraft(chatId: string, draftId: string) {
  updateDrafts(chatId, (drafts) => drafts.filter(({ id }) => id !== draftId));
}

export function addChannelDraftComment({
  chatId, draftId, text, quote, mentionedIds, authorId,
}: Omit<ApiChannelDraftComment, 'id' | 'date'> & { chatId: string; draftId: string }) {
  const comment: ApiChannelDraftComment = {
    id: generateId(),
    authorId,
    text,
    date: getServerTime(),
    quote,
    mentionedIds: mentionedIds?.length ? mentionedIds : undefined,
  };

  return updateDraft(chatId, draftId, (draft) => ({ ...draft, comments: [...draft.comments, comment] }));
}

export function toggleChannelDraftCommentResolved(chatId: string, draftId: string, commentId: string) {
  return updateDraft(chatId, draftId, (draft) => ({
    ...draft,
    comments: draft.comments.map((comment) => (
      comment.id === commentId ? { ...comment, isResolved: !comment.isResolved || undefined } : comment
    )),
  }));
}

// Every media item a draft ever had, so versions can show and restore removed photos while the draft exists
function collectMedia(draft: ApiChannelDraft) {
  return [...draft.media, ...(draft.previousMedia || [])];
}

type StoredDraft = ApiChannelDraft;

function updateDraft(chatId: string, draftId: string, update: (draft: StoredDraft) => StoredDraft) {
  let updated: StoredDraft | undefined;
  updateDrafts(chatId, (drafts) => drafts.map((draft: StoredDraft) => {
    if (draft.id !== draftId) return draft;
    updated = update(draft);
    const currentIds = new Set(updated.media.map(({ id }) => id));
    const removed = collectMedia(draft).filter(({ id }) => !currentIds.has(id));
    updated.previousMedia = removed.length ? removed : undefined;
    return updated;
  }));
  return updated;
}

function updateDrafts(chatId: string, update: (drafts: StoredDraft[]) => StoredDraft[]) {
  const store = readStore();
  store[chatId] = update(store[chatId] || []);
  writeStore(store);
  return true;
}

function findDraft(store: Store, chatId: string, draftId: string): StoredDraft | undefined {
  return store[chatId]?.find(({ id }) => id === draftId);
}

function readStore(): Store {
  if (memoryStore) return structuredClone(memoryStore);

  try {
    return JSON.parse(localStorage.getItem(CHANNEL_DRAFTS_STORAGE_KEY) || '{}') as Store;
  } catch {
    return {};
  }
}

function writeStore(store: Store) {
  try {
    localStorage.setItem(CHANNEL_DRAFTS_STORAGE_KEY, JSON.stringify(store));
    memoryStore = undefined;
  } catch {
    // Large media can exceed the storage quota; the drafts then last only for this session
    memoryStore = store;
  }
}

function generateId() {
  return Math.random().toString(36).slice(2, 10);
}
