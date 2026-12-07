import type { ApiFormattedText } from './messages';

export type ApiChannelDraftState = 'inProgress' | 'ready';

/**
 * A post prepared together by the admins of a channel before it is published. Every admin who can post messages sees
 * the drafts of the channel, can edit them and can comment on them. Subscribers never see them.
 */
export interface ApiChannelDraft {
  id: string;
  chatId: string;
  authorId: string;
  lastEditorId: string;
  text: ApiFormattedText;
  state: ApiChannelDraftState;
  date: number;
  editDate: number;
  comments: ApiChannelDraftComment[];
}

export interface ApiChannelDraftComment {
  id: string;
  authorId: string;
  text: string;
  date: number;
}
