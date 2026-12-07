import {
  memo, useMemo, useState,
} from '../../../lib/teact/teact';
import { getActions } from '../../../global';

import type { ApiChannelDraft, ApiMessage, ApiUser } from '../../../api/types';

import buildClassName from '../../../util/buildClassName';
import { formatDateTime } from '../../../util/localization/dateFormat';
import {
  DEFAULT_PLANNED_HOUR, formatTime, getDraftTitle, getStaggerStyle, getStartOfWeek, isSameDay, setDraftOpenOrigin,
} from './helpers';

import useLang from '../../../hooks/useLang';
import useLastCallback from '../../../hooks/useLastCallback';

import Avatar from '../../common/Avatar';
import Icon from '../../common/icons/Icon';
import Button from '../../ui/Button';

import styles from './ChannelWorkspace.module.scss';

type OwnProps = {
  chatId: string;
  drafts: ApiChannelDraft[];
  usersById: Record<string, ApiUser>;
  scheduledPosts: ApiMessage[];
};

type CalendarItem = {
  key: string;
  date: Date;
  title: string;
  kind: 'scheduled' | 'ready' | 'inProgress';
  draft?: ApiChannelDraft;
};

const DAY_MS = 24 * 60 * 60 * 1000;
const DRAG_TYPE = 'application/x-tt-channel-draft';

const WorkspaceCalendar = ({
  chatId, drafts, usersById, scheduledPosts,
}: OwnProps) => {
  const { setChannelDraftPlannedAt, openChannelDraft } = getActions();
  const lang = useLang();

  const [weekStart, setWeekStart] = useState(() => getStartOfWeek(new Date()));
  const [weekDirection, setWeekDirection] = useState<'next' | 'prev' | undefined>();
  const [dropDay, setDropDay] = useState<number | undefined>();
  const [justDroppedId, setJustDroppedId] = useState<string | undefined>();
  const [isTrayTarget, setIsTrayTarget] = useState(false);

  const days = useMemo(() => (
    Array.from({ length: 7 }, (_, index) => new Date(weekStart.getTime() + index * DAY_MS))
  ), [weekStart]);

  const items = useMemo<CalendarItem[]>(() => {
    const posts: CalendarItem[] = scheduledPosts.map((message) => ({
      key: `post-${message.id}`,
      date: new Date(message.date * 1000),
      title: getDraftTitle(lang, message.content.text?.text || ''),
      kind: 'scheduled',
    }));
    const planned: CalendarItem[] = drafts.filter(({ plannedAt }) => plannedAt).map((draft) => ({
      key: draft.id,
      date: new Date(draft.plannedAt! * 1000),
      title: getDraftTitle(lang, draft.text.text),
      kind: draft.state,
      draft,
    }));
    return [...posts, ...planned].sort((a, b) => a.date.getTime() - b.date.getTime());
  }, [drafts, lang, scheduledPosts]);

  const unplanned = drafts.filter(({ plannedAt }) => !plannedAt);
  const [today] = useState(() => new Date());

  const changeWeek = useLastCallback((offset: number) => {
    setWeekDirection(offset > 0 ? 'next' : 'prev');
    setWeekStart(new Date(weekStart.getTime() + offset * 7 * DAY_MS));
  });

  const handleToday = useLastCallback(() => {
    const start = getStartOfWeek(new Date());
    setWeekDirection(start > weekStart ? 'next' : 'prev');
    setWeekStart(start);
  });

  const handleOpen = useLastCallback((e: React.MouseEvent<HTMLElement>, draft?: ApiChannelDraft) => {
    if (!draft) return;
    setDraftOpenOrigin(e.currentTarget);
    openChannelDraft({ draftId: draft.id });
  });

  const handleDragStart = useLastCallback((e: React.DragEvent<HTMLElement>, draftId: string) => {
    e.dataTransfer.setData(DRAG_TYPE, draftId);
    e.dataTransfer.effectAllowed = 'move';
  });

  const handleDayDragOver = useLastCallback((e: React.DragEvent<HTMLElement>, index: number) => {
    if (!e.dataTransfer.types.includes(DRAG_TYPE)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dropDay !== index) setDropDay(index);
  });

  const handleDayDrop = useLastCallback((e: React.DragEvent<HTMLElement>, day: Date) => {
    e.preventDefault();
    setDropDay(undefined);
    const draftId = e.dataTransfer.getData(DRAG_TYPE);
    const draft = drafts.find(({ id }) => id === draftId);
    if (!draft) return;

    // A planned draft keeps its time of day when it moves to another day
    const previous = draft.plannedAt ? new Date(draft.plannedAt * 1000) : undefined;
    const planned = new Date(day);
    planned.setHours(previous?.getHours() ?? DEFAULT_PLANNED_HOUR, previous?.getMinutes() ?? 0, 0, 0);

    setChannelDraftPlannedAt({ chatId, draftId, plannedAt: Math.round(planned.getTime() / 1000) });
    setJustDroppedId(draftId);
  });

  const handleTrayDragOver = useLastCallback((e: React.DragEvent<HTMLElement>) => {
    if (!e.dataTransfer.types.includes(DRAG_TYPE)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    setIsTrayTarget(true);
  });

  const handleTrayDrop = useLastCallback((e: React.DragEvent<HTMLElement>) => {
    e.preventDefault();
    setIsTrayTarget(false);
    const draftId = e.dataTransfer.getData(DRAG_TYPE);
    if (!draftId) return;
    setChannelDraftPlannedAt({ chatId, draftId, plannedAt: undefined });
    setJustDroppedId(draftId);
  });

  function renderDraftChip(draft: ApiChannelDraft, index: number) {
    const author = usersById[draft.lastEditorId];
    return (
      <div
        key={draft.id}
        className={buildClassName(
          styles.trayChip,
          draft.state === 'ready' && styles.chipReady,
          justDroppedId === draft.id && styles.justDropped,
        )}
        style={getStaggerStyle(index)}
        draggable
        role="button"
        tabIndex={0}
        onDragStart={(e) => handleDragStart(e, draft.id)}
        onClick={(e) => handleOpen(e, draft)}
      >
        <Avatar size="micro" peer={author} />
        <span className={styles.chipTitle}>{getDraftTitle(lang, draft.text.text)}</span>
      </div>
    );
  }

  return (
    <div className={styles.calendar}>
      <div className={styles.calendarToolbar}>
        <Button
          round
          size="tiny"
          color="translucent"
          ariaLabel={lang('ChannelWorkspacePrevWeek')}
          onClick={() => changeWeek(-1)}
        >
          <Icon name="previous" />
        </Button>
        <Button
          round
          size="tiny"
          color="translucent"
          ariaLabel={lang('ChannelWorkspaceNextWeek')}
          onClick={() => changeWeek(1)}
        >
          <Icon name="next" />
        </Button>
        <span className={styles.calendarRange}>
          {`${formatDateTime(lang, days[0], { date: 'long', includeYear: false })} – ${
            formatDateTime(lang, days[6], { date: 'long' })}`}
        </span>
        <button type="button" className={styles.pillButton} onClick={handleToday}>
          {lang('ChannelWorkspaceToday')}
        </button>
      </div>

      <div
        className={buildClassName(styles.tray, isTrayTarget && styles.trayTarget)}
        onDragOver={handleTrayDragOver}
        onDragLeave={() => setIsTrayTarget(false)}
        onDrop={handleTrayDrop}
      >
        <span className={styles.trayLabel}>{lang('ChannelWorkspaceUnplanned')}</span>
        {unplanned.map(renderDraftChip)}
        {!unplanned.length && <span className={styles.trayHint}>{lang('ChannelWorkspaceUnplannedHint')}</span>}
      </div>

      <div
        key={weekStart.getTime()}
        className={buildClassName(
          styles.week,
          weekDirection === 'next' && styles.weekNext,
          weekDirection === 'prev' && styles.weekPrev,
        )}
      >
        {days.map((day, index) => {
          const dayItems = items.filter((item) => isSameDay(item.date, day));
          const isToday = isSameDay(day, today);
          return (
            <div
              key={day.getTime()}
              className={buildClassName(
                styles.day,
                isToday && styles.dayToday,
                day < today && !isToday && styles.dayPast,
                dropDay === index && styles.dayDropTarget,
              )}
              onDragOver={(e) => handleDayDragOver(e, index)}
              onDragLeave={() => setDropDay(undefined)}
              onDrop={(e) => handleDayDrop(e, day)}
            >
              <div className={styles.dayHeader}>
                <span className={styles.dayName}>{formatDateTime(lang, day, { weekday: 'short' })}</span>
                <span className={styles.dayNumber}>{day.getDate()}</span>
              </div>
              {dayItems.map((item, itemIndex) => (
                <div
                  key={item.key}
                  className={buildClassName(
                    styles.event,
                    item.kind === 'scheduled' && styles.eventScheduled,
                    item.kind === 'ready' && styles.eventReady,
                    item.kind === 'inProgress' && styles.eventInProgress,
                    item.draft && justDroppedId === item.draft.id && styles.justDropped,
                  )}
                  style={getStaggerStyle(itemIndex + index)}
                  draggable={Boolean(item.draft)}
                  role={item.draft ? 'button' : undefined}
                  tabIndex={item.draft ? 0 : undefined}
                  onDragStart={item.draft ? (e) => handleDragStart(e, item.draft!.id) : undefined}
                  onClick={(e) => handleOpen(e, item.draft)}
                >
                  <span className={styles.eventTime}>
                    <Icon name={item.kind === 'scheduled' ? 'schedule' : 'document'} />
                    {formatTime(item.date)}
                  </span>
                  <span className={styles.eventTitle}>{item.title}</span>
                </div>
              ))}
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default memo(WorkspaceCalendar);
