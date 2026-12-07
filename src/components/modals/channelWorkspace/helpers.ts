import type { ApiChannelDraft, ApiUser } from '../../../api/types';
import type { LangFn } from '../../../util/localization';

import { getPeerColorKey } from '../../../global/helpers';

import { getPeerColorClass } from '../../../hooks/usePeerColor';

export const DEFAULT_PLANNED_HOUR = 18;

let openOrigin: DOMRect | undefined;

/** Remembers where a draft was opened from, so the editor can grow out of that card */
export function setDraftOpenOrigin(element?: Element) {
  openOrigin = element?.getBoundingClientRect();
}

export function takeDraftOpenOrigin() {
  const origin = openOrigin;
  openOrigin = undefined;
  return origin;
}

export function getDraftTitle(lang: LangFn, text: string) {
  return text.split('\n').find((line) => line.trim()) || lang('ChannelDraftUntitled');
}

export function getDraftContributorIds(draft: ApiChannelDraft) {
  return [...new Set([draft.authorId, ...draft.versions.map(({ editorId }) => editorId)])];
}

/** Each admin keeps the color of their avatar in comments, history and highlighted changes */
export function getAdminColorClass(user?: ApiUser) {
  return getPeerColorClass(getPeerColorKey(user, true) ?? 0);
}

export function getStartOfWeek(date: Date) {
  const start = new Date(date);
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  return start;
}

export function isSameDay(a: Date, b: Date) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

export function formatTime(date: Date) {
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

/** Makes every element of a list enter one after another */
export function getStaggerStyle(index: number) {
  return `--stagger: ${Math.min(index, 12)}`;
}
