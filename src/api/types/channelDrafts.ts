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
  media: ApiChannelDraftMedia[];
  state: ApiChannelDraftState;
  date: number;
  editDate: number;
  // When the admins plan to publish the draft, shown in the calendar of the channel
  plannedAt?: number;
  comments: ApiChannelDraftComment[];
  // Oldest first; the last version matches the current text and media
  versions: ApiChannelDraftVersion[];
  // Media removed from the draft that older versions still show and can bring back
  previousMedia?: ApiChannelDraftMedia[];
}

export interface ApiChannelDraftMedia {
  id: string;
  type: 'photo' | 'video';
  url: string;
  mimeType: string;
  width: number;
  height: number;
}

export interface ApiChannelDraftComment {
  id: string;
  authorId: string;
  text: string;
  date: number;
  // The part of the draft text the comment is about
  quote?: string;
  mentionedIds?: string[];
  isResolved?: boolean;
}

export interface ApiChannelDraftVersion {
  id: string;
  editorId: string;
  date: number;
  text: string;
  mediaIds: string[];
}
