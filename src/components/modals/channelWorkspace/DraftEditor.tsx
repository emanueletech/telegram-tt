import type { TeactNode } from '../../../lib/teact/teact';
import {
  memo, useEffect, useLayoutEffect, useMemo, useRef, useState,
} from '../../../lib/teact/teact';
import { getActions } from '../../../global';

import type {
  ApiChannelDraft, ApiChannelDraftMedia, ApiChannelDraftVersion, ApiUser,
} from '../../../api/types';

import { requestMutation } from '../../../lib/fasterdom/fasterdom';
import { getUserFirstOrLastName } from '../../../global/helpers';
import buildClassName from '../../../util/buildClassName';
import { formatDateTime, formatRelativeAge } from '../../../util/localization/dateFormat';
import { getServerTime } from '../../../util/serverTime';
import { diffWords } from '../../../util/textDiff';
import { readDraftMediaFiles } from './draftMedia';
import { getAdminColorClass, getDraftContributorIds, takeDraftOpenOrigin } from './helpers';

import useFlag from '../../../hooks/useFlag';
import useLang from '../../../hooks/useLang';
import useLastCallback from '../../../hooks/useLastCallback';
import { useStateRef } from '../../../hooks/useStateRef';

import Avatar from '../../common/Avatar';
import CalendarModal from '../../common/CalendarModal';
import Icon from '../../common/icons/Icon';
import Button from '../../ui/Button';
import ConfirmDialog from '../../ui/ConfirmDialog';
import DraftPreview from './DraftPreview';

import styles from './ChannelWorkspace.module.scss';

type OwnProps = {
  chatId: string;
  draft?: ApiChannelDraft;
  usersById: Record<string, ApiUser>;
  adminIds: string[];
  currentUserId: string;
};

type Mode = 'edit' | 'changes' | 'preview';
type SideTab = 'comments' | 'history';

const MODES: Mode[] = ['edit', 'changes', 'preview'];
const MEDIA_DRAG_TYPE = 'application/x-tt-draft-media';
const MAX_QUOTE_LENGTH = 200;
const MIN_SCHEDULE_DELAY = 60;

const DraftEditor = ({
  chatId, draft, usersById, adminIds, currentUserId,
}: OwnProps) => {
  const {
    saveChannelDraft, closeChannelDraft, setChannelDraftState, setChannelDraftPlannedAt, deleteChannelDraft,
    addChannelDraftComment, toggleChannelDraftCommentResolved, restoreChannelDraftVersion, publishChannelDraft,
  } = getActions();
  const lang = useLang();

  const rootRef = useRef<HTMLDivElement>();
  const textareaRef = useRef<HTMLTextAreaElement>();
  const fileInputRef = useRef<HTMLInputElement>();
  const commentInputRef = useRef<HTMLTextAreaElement>();

  const [text, setText] = useState(draft?.text.text || '');
  const [media, setMedia] = useState<ApiChannelDraftMedia[]>(draft?.media || []);
  const [mode, setMode] = useState<Mode>('edit');
  const [sideTab, setSideTab] = useState<SideTab>('comments');
  const [selectedVersionId, setSelectedVersionId] = useState<string | undefined>();
  const [selection, setSelection] = useState<string | undefined>();
  const [pendingQuote, setPendingQuote] = useState<string | undefined>();
  const [comment, setComment] = useState('');
  const [isShowingResolved, setIsShowingResolved] = useState(false);
  const [isFileDragOver, setIsFileDragOver] = useState(false);
  const [draggedMediaId, setDraggedMediaId] = useState<string | undefined>();
  const [isDeleteOpen, openDelete, closeDelete] = useFlag();
  const [calendarPurpose, setCalendarPurpose] = useState<'plan' | 'schedule' | undefined>();

  const savedText = draft?.text.text || '';
  const savedMediaKey = (draft?.media || []).map(({ id }) => id).join();
  const mediaKey = media.map(({ id }) => id).join();
  const isDirty = text !== savedText || mediaKey !== savedMediaKey;
  const hasContent = Boolean(text.trim() || media.length);

  // Takes in edits saved by this editor and by other admins, but not comments or state changes
  const draftRef = useStateRef(draft);
  const draftEditDate = draft?.editDate;
  useEffect(() => {
    const current = draftRef.current;
    if (!current) return;
    setText(current.text.text);
    setMedia(current.media);
  }, [draftEditDate, draftRef]);

  // Grows the editor out of the card it was opened from
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const origin = takeDraftOpenOrigin();
    const rect = root.getBoundingClientRect();
    const from = origin
      ? `translate(${origin.left - rect.left}px, ${origin.top - rect.top}px) `
      + `scale(${origin.width / rect.width}, ${origin.height / rect.height})`
      : 'translateY(24px) scale(0.96)';
    root.animate([
      { transform: from, opacity: origin ? 0.6 : 0, borderRadius: '24px' },
      { transform: 'none', opacity: 1, borderRadius: '0' },
    ], { duration: origin ? 460 : 320, easing: 'cubic-bezier(0.2, 1, 0.3, 1)' });
  }, []);

  const otherAdmins = useMemo(() => (
    adminIds.filter((id) => id !== currentUserId).map((id) => usersById[id]).filter(Boolean)
  ), [adminIds, currentUserId, usersById]);

  const mentionQuery = comment.match(/(?:^|\s)@(\S*)$/)?.[1];
  const mentionSuggestions = mentionQuery !== undefined
    ? otherAdmins.filter((user) => user.firstName?.toLowerCase().startsWith(mentionQuery.toLowerCase()))
    : [];

  const save = useLastCallback(() => {
    if (!isDirty || !hasContent) return;
    saveChannelDraft({
      chatId, draftId: draft?.id, text, media,
    });
  });

  const handleBack = useLastCallback(() => {
    save();
    const root = rootRef.current;
    if (!root) {
      closeChannelDraft();
      return;
    }
    root.animate([
      { transform: 'none', opacity: 1 },
      { transform: 'translateY(16px) scale(0.97)', opacity: 0 },
    ], { duration: 180, easing: 'ease-in' }).onfinish = () => closeChannelDraft();
  });

  const handleKeyDown = useLastCallback((e: React.KeyboardEvent<HTMLDivElement>) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      save();
    }
  });

  const addFiles = useLastCallback(async (files: File[]) => {
    const added = await readDraftMediaFiles(files);
    if (added.length) setMedia((current) => [...current, ...added]);
  });

  const handleFileInput = useLastCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    void addFiles(files);
  });

  const handleRootDragOver = useLastCallback((e: React.DragEvent<HTMLDivElement>) => {
    if (!e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();
    if (!isFileDragOver) setIsFileDragOver(true);
  });

  const handleRootDrop = useLastCallback((e: React.DragEvent<HTMLDivElement>) => {
    if (!e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();
    setIsFileDragOver(false);
    void addFiles(Array.from(e.dataTransfer.files));
  });

  const handleMediaDrop = useLastCallback((e: React.DragEvent<HTMLElement>, targetId: string) => {
    const movedId = e.dataTransfer.getData(MEDIA_DRAG_TYPE);
    setDraggedMediaId(undefined);
    if (!movedId || movedId === targetId) return;
    e.preventDefault();
    e.stopPropagation();
    setMedia((current) => {
      const moved = current.find(({ id }) => id === movedId)!;
      const rest = current.filter(({ id }) => id !== movedId);
      const targetIndex = rest.findIndex(({ id }) => id === targetId);
      return [...rest.slice(0, targetIndex), moved, ...rest.slice(targetIndex)];
    });
  });

  const handleSelect = useLastCallback(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    const selected = textarea.value.slice(textarea.selectionStart, textarea.selectionEnd).trim();
    setSelection(selected ? selected.slice(0, MAX_QUOTE_LENGTH) : undefined);
  });

  const handleCommentOnSelection = useLastCallback(() => {
    if (!selection) return;
    setPendingQuote(selection);
    setSideTab('comments');
  });

  const handleSendComment = useLastCallback(() => {
    // The field can be ahead of the state while typing fast
    const trimmed = (commentInputRef.current?.value ?? comment).trim();
    if (!draft || !trimmed) return;
    const mentionedIds = otherAdmins
      .filter((user) => user.firstName && trimmed.includes(`@${user.firstName}`))
      .map(({ id }) => id);
    addChannelDraftComment({
      chatId, draftId: draft.id, text: trimmed, quote: pendingQuote, mentionedIds,
    });
    setComment('');
    setPendingQuote(undefined);
  });

  const handleCommentKeyDown = useLastCallback((e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (mentionSuggestions.length) {
        insertMention(mentionSuggestions[0]);
      } else {
        handleSendComment();
      }
    }
  });

  const insertMention = useLastCallback((user: ApiUser) => {
    const input = commentInputRef.current;
    const value = (input?.value ?? comment).replace(/@(\S*)$/, `@${user.firstName} `);
    setComment(value);
    if (input) {
      requestMutation(() => {
        input.value = value;
        input.focus();
      });
    }
  });

  const handleQuoteClick = useLastCallback((quote: string) => {
    setMode('edit');
    requestAnimationFrame(() => {
      const textarea = textareaRef.current;
      const start = textarea?.value.indexOf(quote) ?? -1;
      if (!textarea || start < 0) return;
      textarea.focus();
      textarea.setSelectionRange(start, start + quote.length);
    });
  });

  const handleSelectVersion = useLastCallback((versionId: string) => {
    setSelectedVersionId(versionId);
    setMode('changes');
  });

  const handlePublish = useLastCallback(() => {
    if (!draft || !hasContent) return;
    save();
    publishChannelDraft({ chatId, draftId: draft.id });
  });

  const handleCalendarSubmit = useLastCallback((date: Date) => {
    const at = Math.round(date.getTime() / 1000);
    const purpose = calendarPurpose;
    setCalendarPurpose(undefined);
    if (!draft) return;
    if (purpose === 'plan') {
      setChannelDraftPlannedAt({ chatId, draftId: draft.id, plannedAt: at });
    } else {
      save();
      publishChannelDraft({ chatId, draftId: draft.id, scheduledAt: at });
    }
  });

  const handleDelete = useLastCallback(() => {
    closeDelete();
    if (!draft) return;
    deleteChannelDraft({ chatId, draftId: draft.id });
    closeChannelDraft();
  });

  const versions = draft?.versions || [];
  const selectedVersionIndex = selectedVersionId
    ? versions.findIndex(({ id }) => id === selectedVersionId)
    : versions.length - 1;
  const selectedVersion = versions[selectedVersionIndex];

  const allMedia = useMemo(() => {
    const byId = new Map<string, ApiChannelDraftMedia>();
    [...(draft?.previousMedia || []), ...(draft?.media || []), ...media].forEach((item) => byId.set(item.id, item));
    return byId;
  }, [draft?.media, draft?.previousMedia, media]);

  const openComments = draft?.comments.filter(({ isResolved }) => !isResolved) || [];
  const resolvedComments = draft?.comments.filter(({ isResolved }) => isResolved) || [];
  const highlightedQuotes = openComments.map(({ quote }) => quote).filter(Boolean);

  function renderUserName(userId: string) {
    const user = usersById[userId];
    return getUserFirstOrLastName(lang, user) || '';
  }

  function renderHighlightedText() {
    const ranges: { start: number; end: number }[] = [];
    highlightedQuotes.forEach((quote) => {
      const start = text.indexOf(quote);
      if (start >= 0) ranges.push({ start, end: start + quote.length });
    });
    ranges.sort((a, b) => a.start - b.start);

    const parts: TeactNode[] = [];
    let position = 0;
    ranges.forEach(({ start, end }) => {
      if (start < position) return;
      parts.push(text.slice(position, start));
      parts.push(<mark className={styles.quoteMark}>{text.slice(start, end)}</mark>);
      position = end;
    });
    parts.push(`${text.slice(position)}\n`);
    return parts;
  }

  function renderMediaStrip() {
    return (
      <div className={styles.mediaStrip}>
        {media.map((item, index) => (
          <div
            key={item.id}
            className={buildClassName(styles.mediaThumb, draggedMediaId === item.id && styles.mediaThumbDragged)}
            style={`--stagger: ${index}`}
            draggable
            onDragStart={(e) => {
              e.dataTransfer.setData(MEDIA_DRAG_TYPE, item.id);
              setDraggedMediaId(item.id);
            }}
            onDragEnd={() => setDraggedMediaId(undefined)}
            onDragOver={(e) => {
              if (e.dataTransfer.types.includes(MEDIA_DRAG_TYPE)) e.preventDefault();
            }}
            onDrop={(e) => handleMediaDrop(e, item.id)}
          >
            {item.type === 'video'
              ? <video src={item.url} muted playsInline autoPlay loop />
              : <img src={item.url} alt="" draggable={false} />}
            {item.type === 'video' && <Icon name="play" className={styles.mediaVideoBadge} />}
            <button
              type="button"
              className={styles.mediaRemove}
              aria-label={lang('ChannelDraftRemoveMedia')}
              onClick={() => setMedia((current) => current.filter(({ id }) => id !== item.id))}
            >
              <Icon name="close" />
            </button>
          </div>
        ))}
        <button
          type="button"
          className={styles.mediaAdd}
          aria-label={lang('ChannelDraftAddMedia')}
          onClick={() => fileInputRef.current?.click()}
        >
          <Icon name="media-add" />
          <span>{lang('ChannelDraftAddMedia')}</span>
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*,video/*"
          multiple
          className={styles.hiddenInput}
          onChange={handleFileInput}
        />
      </div>
    );
  }

  function renderEditMode() {
    return (
      <div className={styles.editPane}>
        {renderMediaStrip()}
        <div className={styles.selectionBar}>
          {selection && draft ? (
            <button type="button" className={styles.selectionButton} onClick={handleCommentOnSelection}>
              <Icon name="comments" />
              {lang('ChannelDraftCommentOnSelection')}
            </button>
          ) : undefined}
        </div>
        <div className={styles.textEditor}>
          <div className={styles.textMirror} aria-hidden>{renderHighlightedText()}</div>
          <textarea
            ref={textareaRef}
            className={styles.textArea}
            value={text}
            placeholder={lang('ChannelDraftTextPlaceholder')}
            dir="auto"
            onChange={(e) => setText(e.target.value)}
            onSelect={handleSelect}
            onKeyUp={handleSelect}
            onMouseUp={handleSelect}
          />
        </div>
      </div>
    );
  }

  function renderChangesMode() {
    if (!selectedVersion) {
      return <div className={styles.emptyPane}>{lang('ChannelDraftVersionCreated')}</div>;
    }
    const previous = versions[selectedVersionIndex - 1];
    const parts = diffWords(previous?.text || '', selectedVersion.text);
    const colorClass = getAdminColorClass(usersById[selectedVersion.editorId]);
    const previousMediaIds = new Set(previous?.mediaIds || []);
    const currentMediaIds = new Set(selectedVersion.mediaIds);
    const mediaChanges = [
      ...selectedVersion.mediaIds.map((id) => ({ id, isAdded: !previousMediaIds.has(id) })),
      ...(previous?.mediaIds || []).filter((id) => !currentMediaIds.has(id)).map((id) => ({ id, isRemoved: true })),
    ];

    return (
      <div key={selectedVersion.id} className={buildClassName(styles.changesPane, colorClass)}>
        <div className={styles.changesHeader}>
          <Avatar size="tiny" peer={usersById[selectedVersion.editorId]} />
          {lang('ChannelDraftChangesBy', {
            user: renderUserName(selectedVersion.editorId),
            time: formatRelativeAge(lang, new Date(selectedVersion.date * 1000)),
          })}
        </div>
        {Boolean(mediaChanges.length) && (
          <div className={styles.mediaStrip}>
            {mediaChanges.map(({ id, isAdded, isRemoved }: { id: string; isAdded?: boolean; isRemoved?: boolean }) => {
              const item = allMedia.get(id);
              if (!item) return undefined;
              return (
                <div
                  key={id}
                  className={buildClassName(
                    styles.mediaThumb,
                    isAdded && styles.mediaAdded,
                    isRemoved && styles.mediaRemoved,
                  )}
                >
                  {item.type === 'video' ? <video src={item.url} muted /> : <img src={item.url} alt="" />}
                </div>
              );
            })}
          </div>
        )}
        <div className={styles.diffText} dir="auto">
          {parts.map((part) => (
            part.type === 'equal' ? part.text : (
              <span className={part.type === 'insert' ? styles.diffInsert : styles.diffDelete}>{part.text}</span>
            )
          ))}
        </div>
      </div>
    );
  }

  function renderVersionSummary(version: ApiChannelDraftVersion, index: number) {
    if (!index) return lang('ChannelDraftVersionCreated');
    const previous = versions[index - 1];
    const parts = diffWords(previous.text, version.text);
    const countWords = (type: 'insert' | 'delete') => parts
      .filter((part) => part.type === type)
      .reduce((sum, part) => sum + (part.text.match(/\S+/g)?.length || 0), 0);
    const added = countWords('insert');
    const removed = countWords('delete');
    const mediaAdded = version.mediaIds.filter((id) => !previous.mediaIds.includes(id)).length;
    const mediaRemoved = previous.mediaIds.filter((id) => !version.mediaIds.includes(id)).length;

    const summary = [
      added && lang('ChannelDraftWordsAdded', { count: added }, { pluralValue: added }),
      removed && lang('ChannelDraftWordsRemoved', { count: removed }, { pluralValue: removed }),
      mediaAdded && lang('ChannelDraftMediaAdded', { count: mediaAdded }),
      mediaRemoved && lang('ChannelDraftMediaRemoved', { count: mediaRemoved }),
    ].filter(Boolean);
    return summary.length ? summary.join(' · ') : lang('ChannelDraftVersionNoTextChanges');
  }

  function renderCommentText(value: string) {
    return value.split(/(@\S+)/g).map((part) => {
      const isMention = part.startsWith('@')
        && otherAdmins.concat(usersById[currentUserId]).some((user) => part.startsWith(`@${user?.firstName}`));
      return isMention ? <span className={styles.mention}>{part}</span> : part;
    });
  }

  function renderComments() {
    if (!draft) return <div className={styles.sideEmpty}>{lang('ChannelDraftNoComments')}</div>;
    const visible = isShowingResolved ? [...openComments, ...resolvedComments] : openComments;

    return (
      <div className={styles.sideContent}>
        <div className={styles.commentList}>
          {!draft.comments.length && <div className={styles.sideEmpty}>{lang('ChannelDraftNoComments')}</div>}
          {visible.map((item, index) => (
            <div
              key={item.id}
              className={buildClassName(
                styles.comment,
                getAdminColorClass(usersById[item.authorId]),
                item.isResolved && styles.commentResolved,
              )}
              style={`--stagger: ${index}`}
            >
              <Avatar size="small" peer={usersById[item.authorId]} />
              <div className={styles.commentBody}>
                <div className={styles.commentHeader}>
                  <span className={styles.commentAuthor}>{renderUserName(item.authorId)}</span>
                  <span className={styles.commentTime}>{formatRelativeAge(lang, new Date(item.date * 1000))}</span>
                  <button
                    type="button"
                    className={styles.resolveButton}
                    aria-label={lang(item.isResolved ? 'ChannelDraftReopen' : 'ChannelDraftResolve')}
                    title={lang(item.isResolved ? 'ChannelDraftReopen' : 'ChannelDraftResolve')}
                    onClick={() => toggleChannelDraftCommentResolved({ chatId, draftId: draft.id, commentId: item.id })}
                  >
                    <Icon name={item.isResolved ? 'undo' : 'check'} />
                  </button>
                </div>
                {item.quote && (
                  <button type="button" className={styles.commentQuote} onClick={() => handleQuoteClick(item.quote!)}>
                    {item.quote}
                  </button>
                )}
                <div className={styles.commentText} dir="auto">{renderCommentText(item.text)}</div>
              </div>
            </div>
          ))}
          {Boolean(resolvedComments.length) && (
            <button
              type="button"
              className={styles.linkButton}
              onClick={() => setIsShowingResolved(!isShowingResolved)}
            >
              {lang('ChannelDraftShowResolved', { count: resolvedComments.length })}
            </button>
          )}
        </div>
        <div className={styles.commentComposer}>
          {pendingQuote && (
            <div className={styles.pendingQuote}>
              <span>{lang('ChannelDraftCommentQuote', { quote: pendingQuote })}</span>
              <button type="button" aria-label={lang('Close')} onClick={() => setPendingQuote(undefined)}>
                <Icon name="close" />
              </button>
            </div>
          )}
          {Boolean(mentionSuggestions.length) && (
            <div className={styles.mentionMenu}>
              {mentionSuggestions.map((user) => (
                <button
                  key={user.id}
                  type="button"
                  className={styles.mentionOption}
                  onClick={() => insertMention(user)}
                >
                  <Avatar size="micro" peer={user} />
                  {getUserFirstOrLastName(lang, user)}
                </button>
              ))}
            </div>
          )}
          <div className={styles.commentInputRow}>
            <textarea
              ref={commentInputRef}
              className={styles.commentInput}
              rows={1}
              value={comment}
              placeholder={lang('ChannelDraftCommentPlaceholder')}
              onChange={(e) => setComment(e.target.value)}
              onKeyDown={handleCommentKeyDown}
            />
            <Button
              round
              size="smaller"
              color="translucent"
              ariaLabel={lang('ChannelDraftCommentSend')}
              disabled={!comment.trim()}
              onClick={handleSendComment}
            >
              <Icon name="send" />
            </Button>
          </div>
        </div>
      </div>
    );
  }

  function renderHistory() {
    if (!versions.length) return <div className={styles.sideEmpty}>{lang('ChannelDraftUnsaved')}</div>;
    return (
      <div className={styles.sideContent}>
        <div className={styles.versionList}>
          {[...versions].reverse().map((version, reversedIndex) => {
            const index = versions.length - 1 - reversedIndex;
            const isCurrent = index === versions.length - 1;
            const isSelected = mode === 'changes' && index === selectedVersionIndex;
            return (
              <div
                key={version.id}
                className={buildClassName(
                  styles.version,
                  getAdminColorClass(usersById[version.editorId]),
                  isSelected && styles.versionSelected,
                )}
                style={`--stagger: ${reversedIndex}`}
                role="button"
                tabIndex={0}
                onClick={() => handleSelectVersion(version.id)}
              >
                <span className={styles.versionDot} />
                <Avatar size="small" peer={usersById[version.editorId]} />
                <div className={styles.versionBody}>
                  <div className={styles.versionHeader}>
                    <span className={styles.commentAuthor}>{renderUserName(version.editorId)}</span>
                    <span className={styles.commentTime}>
                      {formatRelativeAge(lang, new Date(version.date * 1000))}
                    </span>
                  </div>
                  <div className={styles.versionSummary}>{renderVersionSummary(version, index)}</div>
                </div>
                {isCurrent ? (
                  <span className={styles.currentBadge}>{lang('ChannelDraftVersionCurrent')}</span>
                ) : (
                  <button
                    type="button"
                    className={styles.pillButton}
                    onClick={(e) => {
                      e.stopPropagation();
                      restoreChannelDraftVersion({ chatId, draftId: draft!.id, versionId: version.id });
                      setSelectedVersionId(undefined);
                    }}
                  >
                    {lang('ChannelDraftRestore')}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  const contributors = draft ? getDraftContributorIds(draft) : [currentUserId];
  const isReady = draft?.state === 'ready';

  return (
    <div
      ref={rootRef}
      className={styles.editor}
      onKeyDown={handleKeyDown}
      onDragOver={handleRootDragOver}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setIsFileDragOver(false);
      }}
      onDrop={handleRootDrop}
    >
      <div className={styles.editorTopBar}>
        <Button round size="smaller" color="translucent" ariaLabel={lang('Back')} onClick={handleBack}>
          <Icon name="arrow-left" />
        </Button>
        <div className={styles.segmented} role="tablist">
          {MODES.map((item) => (
            <button
              key={item}
              type="button"
              role="tab"
              aria-selected={mode === item}
              className={buildClassName(styles.segment, mode === item && styles.segmentActive)}
              disabled={item === 'changes' && !versions.length}
              onClick={() => {
                if (item === 'changes') setSelectedVersionId(undefined);
                setMode(item);
              }}
            >
              <Icon name={item === 'edit' ? 'edit' : item === 'changes' ? 'clock' : 'eye'} />
              {lang(item === 'edit' ? 'ChannelDraftModeEdit' : item === 'changes'
                ? 'ChannelDraftModeChanges' : 'ChannelDraftModePreview')}
            </button>
          ))}
        </div>
        <div className={styles.avatarStack}>
          {contributors.map((userId) => (
            <Avatar key={userId} size="small" peer={usersById[userId]} className={styles.stackedAvatar} />
          ))}
        </div>
        {isDirty && <span className={styles.unsavedBadge}>{lang('ChannelDraftUnsaved')}</span>}
        <Button
          size="smaller"
          pill
          color={isDirty ? 'primary' : 'translucent'}
          disabled={!isDirty || !hasContent}
          onClick={save}
        >
          {lang('Save')}
        </Button>
      </div>

      <div className={styles.editorBody}>
        <div className={styles.editorMain}>
          <div key={mode} className={styles.modePane}>
            {mode === 'edit' && renderEditMode()}
            {mode === 'changes' && renderChangesMode()}
            {mode === 'preview' && (
              <DraftPreview chatId={chatId} text={text} media={media} date={getServerTime()} />
            )}
          </div>
        </div>
        <aside className={styles.editorSide}>
          <div className={styles.sideTabs} role="tablist">
            {(['comments', 'history'] as SideTab[]).map((tab) => (
              <button
                key={tab}
                type="button"
                role="tab"
                aria-selected={sideTab === tab}
                className={buildClassName(styles.sideTab, sideTab === tab && styles.sideTabActive)}
                onClick={() => setSideTab(tab)}
              >
                {lang(tab === 'comments' ? 'ChannelDraftCommentsTab' : 'ChannelDraftHistoryTab')}
                <span className={styles.sideTabCount}>
                  {tab === 'comments' ? openComments.length : versions.length}
                </span>
              </button>
            ))}
          </div>
          <div key={sideTab} className={styles.sidePane}>
            {sideTab === 'comments' ? renderComments() : renderHistory()}
          </div>
        </aside>
      </div>

      <div className={styles.editorFooter}>
        <div className={styles.segmented}>
          {(['inProgress', 'ready'] as const).map((state) => (
            <button
              key={state}
              type="button"
              className={buildClassName(
                styles.segment,
                (draft?.state || 'inProgress') === state && styles.segmentActive,
                state === 'ready' && styles.segmentReady,
              )}
              disabled={!draft}
              onClick={() => draft && setChannelDraftState({ chatId, draftId: draft.id, state })}
            >
              {state === 'ready' && <Icon name="check" />}
              {lang(state === 'ready' ? 'ChannelDraftStateReady' : 'ChannelDraftStateInProgress')}
            </button>
          ))}
        </div>
        <button
          type="button"
          className={buildClassName(styles.pillButton, draft?.plannedAt && styles.pillButtonActive)}
          disabled={!draft}
          onClick={() => setCalendarPurpose('plan')}
        >
          <Icon name="calendar" />
          {draft?.plannedAt
            ? lang('ChannelDraftPlanned', {
              date: formatDateTime(lang, new Date(draft.plannedAt * 1000), { date: 'short', time: 'short' }),
            })
            : lang('ChannelDraftPlan')}
        </button>
        <div className={styles.footerSpacer} />
        <Button
          round
          size="smaller"
          color="translucent"
          ariaLabel={lang('ChannelDraftDelete')}
          disabled={!draft}
          onClick={openDelete}
        >
          <Icon name="delete" />
        </Button>
        <Button
          size="smaller"
          pill
          color="translucent-bordered"
          disabled={!draft || !hasContent}
          onClick={() => setCalendarPurpose('schedule')}
        >
          <Icon name="schedule" />
          {lang('ChannelDraftSchedule')}
        </Button>
        <Button
          size="smaller"
          pill
          color="primary"
          className={buildClassName(isReady && styles.publishReady)}
          disabled={!draft || !hasContent}
          onClick={handlePublish}
        >
          <Icon name="send" />
          {lang('ChannelDraftPublish')}
        </Button>
      </div>

      {isFileDragOver && (
        <div className={styles.dropOverlay}>
          <Icon name="media-add" />
          {lang('ChannelDraftDropMedia')}
        </div>
      )}

      <ConfirmDialog
        isOpen={isDeleteOpen}
        onClose={closeDelete}
        text={lang('ChannelDraftDeleteConfirm')}
        confirmLabel={lang('ChannelDraftDelete')}
        confirmHandler={handleDelete}
        confirmIsDestructive
      />
      <CalendarModal
        isOpen={Boolean(calendarPurpose)}
        isFutureMode
        withTimePicker
        selectedAt={draft?.plannedAt ? draft.plannedAt * 1000 : undefined}
        minAt={(getServerTime() + MIN_SCHEDULE_DELAY) * 1000}
        submitButtonLabel={lang(calendarPurpose === 'plan' ? 'ChannelDraftPlan' : 'ChannelDraftSchedule')}
        onClose={() => setCalendarPurpose(undefined)}
        onSubmit={handleCalendarSubmit}
      />
    </div>
  );
};

export default memo(DraftEditor);
