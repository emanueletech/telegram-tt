import {
  memo, useLayoutEffect, useRef, useState,
} from '../../../lib/teact/teact';
import { getActions } from '../../../global';

import type {
  ApiChannelDraft, ApiChannelDraftState, ApiMessage, ApiUser,
} from '../../../api/types';

import buildClassName from '../../../util/buildClassName';
import { formatDateTime, formatRelativeAge } from '../../../util/localization/dateFormat';
import {
  formatTime, getDraftContributorIds, getDraftTitle, getStaggerStyle, setDraftOpenOrigin,
} from './helpers';

import useLang from '../../../hooks/useLang';
import useLastCallback from '../../../hooks/useLastCallback';

import Avatar from '../../common/Avatar';
import Icon from '../../common/icons/Icon';

import styles from './ChannelWorkspace.module.scss';

type OwnProps = {
  chatId: string;
  drafts: ApiChannelDraft[];
  usersById: Record<string, ApiUser>;
  scheduledPosts: ApiMessage[];
};

type Column = {
  state: ApiChannelDraftState;
  titleKey: 'ChannelWorkspaceColumnInProgress' | 'ChannelWorkspaceColumnReady';
};

const COLUMNS: Column[] = [
  { state: 'inProgress', titleKey: 'ChannelWorkspaceColumnInProgress' },
  { state: 'ready', titleKey: 'ChannelWorkspaceColumnReady' },
];
const DRAG_TYPE = 'application/x-tt-channel-draft';
const MAX_AVATARS = 3;

const WorkspaceBoard = ({
  chatId, drafts, usersById, scheduledPosts,
}: OwnProps) => {
  const { setChannelDraftState, openChannelDraft } = getActions();
  const lang = useLang();

  const rootRef = useRef<HTMLDivElement>();
  const movedCardRef = useRef<{ id: string; rect: DOMRect } | undefined>();
  const [draggedId, setDraggedId] = useState<string | undefined>();
  const [dropState, setDropState] = useState<ApiChannelDraftState | undefined>();

  // Slides a card that changed column from where it was dropped to its new place
  useLayoutEffect(() => {
    const moved = movedCardRef.current;
    if (!moved) return;
    movedCardRef.current = undefined;

    const card = rootRef.current?.querySelector<HTMLElement>(`[data-draft-id="${moved.id}"]`);
    if (!card) return;
    const rect = card.getBoundingClientRect();
    card.animate([
      {
        transform: `translate(${moved.rect.left - rect.left}px, ${moved.rect.top - rect.top}px) rotate(-2deg)`,
        boxShadow: '0 16px 32px rgba(0, 0, 0, 0.18)',
      },
      { transform: 'none', boxShadow: 'none' },
    ], { duration: 420, easing: 'cubic-bezier(0.2, 1.25, 0.4, 1)' });
  }, [drafts]);

  const handleOpen = useLastCallback((e: React.MouseEvent<HTMLElement>, draftId: string) => {
    setDraftOpenOrigin(e.currentTarget);
    openChannelDraft({ draftId });
  });

  const handleDragStart = useLastCallback((e: React.DragEvent<HTMLElement>, draftId: string) => {
    e.dataTransfer.setData(DRAG_TYPE, draftId);
    e.dataTransfer.effectAllowed = 'move';
    setDraggedId(draftId);
  });

  const handleDragEnd = useLastCallback(() => {
    setDraggedId(undefined);
    setDropState(undefined);
  });

  const handleDragOver = useLastCallback((e: React.DragEvent<HTMLElement>, state: ApiChannelDraftState) => {
    if (!e.dataTransfer.types.includes(DRAG_TYPE)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dropState !== state) setDropState(state);
  });

  const handleDrop = useLastCallback((e: React.DragEvent<HTMLElement>, state: ApiChannelDraftState) => {
    e.preventDefault();
    const draftId = e.dataTransfer.getData(DRAG_TYPE);
    setDropState(undefined);
    setDraggedId(undefined);

    const draft = drafts.find(({ id }) => id === draftId);
    if (!draft || draft.state === state) return;

    const card = rootRef.current?.querySelector(`[data-draft-id="${draftId}"]`);
    if (card) {
      // The card lands where the pointer let it go
      const rect = card.getBoundingClientRect();
      const dropped = new DOMRect(e.clientX - rect.width / 2, e.clientY - 24, rect.width, rect.height);
      movedCardRef.current = { id: draftId, rect: dropped };
    }
    setChannelDraftState({ chatId, draftId, state });
  });

  function renderCard(draft: ApiChannelDraft, index: number) {
    const cover = draft.media[0];
    const contributors = getDraftContributorIds(draft);
    const openComments = draft.comments.filter(({ isResolved }) => !isResolved).length;

    return (
      <div
        key={draft.id}
        data-draft-id={draft.id}
        className={buildClassName(styles.card, draggedId === draft.id && styles.cardDragged)}
        style={getStaggerStyle(index)}
        draggable
        role="button"
        tabIndex={0}
        onDragStart={(e) => handleDragStart(e, draft.id)}
        onDragEnd={handleDragEnd}
        onClick={(e) => handleOpen(e, draft.id)}
      >
        {cover && (
          <div className={styles.cardCover}>
            {cover.type === 'video'
              ? <video src={cover.url} muted playsInline preload="metadata" />
              : <img src={cover.url} alt="" draggable={false} />}
            {draft.media.length > 1 && (
              <span className={styles.cardMediaCount}>
                <Icon name="media" />
                {draft.media.length}
              </span>
            )}
          </div>
        )}
        <div className={styles.cardBody}>
          <div className={styles.cardTitle} dir="auto">{getDraftTitle(lang, draft.text.text)}</div>
          {Boolean(draft.plannedAt) && (
            <div className={styles.cardPlanned}>
              <Icon name="calendar" />
              {formatDateTime(lang, new Date(draft.plannedAt * 1000), { date: 'short', time: 'short' })}
            </div>
          )}
          <div className={styles.cardMeta}>
            <div className={styles.avatarStack}>
              {contributors.slice(0, MAX_AVATARS).map((userId) => (
                <Avatar key={userId} size="micro" peer={usersById[userId]} className={styles.stackedAvatar} />
              ))}
            </div>
            <span className={styles.cardTime}>
              {formatRelativeAge(lang, new Date(draft.editDate * 1000))}
            </span>
            {Boolean(openComments) && (
              <span className={styles.cardComments}>
                <Icon name="comments" />
                {openComments}
              </span>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div ref={rootRef} className={styles.board}>
      {COLUMNS.map(({ state, titleKey }) => {
        const columnDrafts = drafts.filter((draft) => draft.state === state);
        return (
          <section
            key={state}
            className={buildClassName(
              styles.column,
              state === 'ready' && styles.columnReady,
              dropState === state && styles.columnDropTarget,
            )}
            onDragOver={(e) => handleDragOver(e, state)}
            onDragLeave={() => setDropState(undefined)}
            onDrop={(e) => handleDrop(e, state)}
          >
            <h3 className={styles.columnTitle}>
              <span className={styles.columnDot} />
              {lang(titleKey)}
              <span className={styles.columnCount}>{columnDrafts.length}</span>
            </h3>
            <div className={styles.columnCards}>
              {columnDrafts.map(renderCard)}
              {(!columnDrafts.length || draggedId) && (
                <div className={styles.dropPlaceholder}>{lang('ChannelWorkspaceDropHere')}</div>
              )}
            </div>
          </section>
        );
      })}
      <section className={buildClassName(styles.column, styles.columnScheduled)}>
        <h3 className={styles.columnTitle}>
          <span className={styles.columnDot} />
          {lang('ChannelWorkspaceColumnScheduled')}
          <span className={styles.columnCount}>{scheduledPosts.length}</span>
        </h3>
        <div className={styles.columnCards}>
          {scheduledPosts.map((message, index) => {
            const date = new Date(message.date * 1000);
            return (
              <div
                key={message.id}
                className={buildClassName(styles.card, styles.cardScheduled)}
                style={getStaggerStyle(index)}
              >
                <div className={styles.cardBody}>
                  <div className={styles.cardPlanned}>
                    <Icon name="schedule" />
                    {`${formatDateTime(lang, date, { date: 'short' })}, ${formatTime(date)}`}
                  </div>
                  <div className={styles.cardTitle} dir="auto">
                    {getDraftTitle(lang, message.content.text?.text || '')}
                  </div>
                </div>
              </div>
            );
          })}
          {!scheduledPosts.length && (
            <div className={styles.dropPlaceholder}>{lang('ChannelWorkspaceNoScheduled')}</div>
          )}
        </div>
      </section>
    </div>
  );
};

export default memo(WorkspaceBoard);
