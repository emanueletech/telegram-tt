import type {
  ApiChannelDraft, ApiChannelDraftComment, ApiChannelDraftState, ApiFormattedText,
} from '../../api/types';

import { getServerTime } from '../serverTime';

/**
 * Stands in for the server side of shared channel drafts while the feature is a proposal. Each method matches a
 * request described in `docs/proposals/shared-channel-drafts.md`. Drafts are kept in `localStorage`, so they are
 * shared between the tabs of one browser only. Enabled only with `FEATURE_PREVIEW=1`.
 */
const STORAGE_KEY = 'tt-preview-channel-drafts';

type Store = Record<string, ApiChannelDraft[]>;

export function fetchChannelDrafts(chatId: string) {
  return sortDrafts(readStore()[chatId] || []);
}

export function saveChannelDraft({
  chatId, draftId, text, state, editorId,
}: {
  chatId: string;
  draftId?: string;
  text: ApiFormattedText;
  state: ApiChannelDraftState;
  editorId: string;
}) {
  const store = readStore();
  const drafts = store[chatId] || [];
  const now = getServerTime();
  const existing = draftId ? drafts.find(({ id }) => id === draftId) : undefined;

  const draft: ApiChannelDraft = existing ? {
    ...existing,
    text,
    state,
    lastEditorId: editorId,
    editDate: now,
  } : {
    id: generateId(),
    chatId,
    authorId: editorId,
    lastEditorId: editorId,
    text,
    state,
    date: now,
    editDate: now,
    comments: [],
  };

  store[chatId] = existing ? drafts.map((item) => (item.id === draft.id ? draft : item)) : [draft, ...drafts];
  writeStore(store);

  return draft;
}

export function deleteChannelDraft(chatId: string, draftId: string) {
  const store = readStore();
  store[chatId] = (store[chatId] || []).filter(({ id }) => id !== draftId);
  writeStore(store);
}

export function addChannelDraftComment({
  chatId, draftId, text, authorId,
}: {
  chatId: string;
  draftId: string;
  text: string;
  authorId: string;
}) {
  const store = readStore();
  const draft = store[chatId]?.find(({ id }) => id === draftId);
  if (!draft) return undefined;

  const comment: ApiChannelDraftComment = {
    id: generateId(),
    authorId,
    text,
    date: getServerTime(),
  };
  draft.comments = [...draft.comments, comment];
  writeStore(store);

  return draft;
}

function sortDrafts(drafts: ApiChannelDraft[]) {
  return [...drafts].sort((a, b) => b.editDate - a.editDate);
}

function readStore(): Store {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') as Store;
  } catch {
    return {};
  }
}

function writeStore(store: Store) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch {
    // Storage may be full or unavailable; the drafts then last only for this session
  }
}

function generateId() {
  return Math.random().toString(36).slice(2, 10);
}
