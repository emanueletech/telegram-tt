import {
  memo, useEffect, useMemo, useState,
} from '../../../lib/teact/teact';
import { getActions, withGlobal } from '../../../global';

import type { ApiChannelDraft, ApiUser } from '../../../api/types';
import { ManagementScreens } from '../../../types';

import { getUserFirstOrLastName } from '../../../global/helpers';
import { selectTabState } from '../../../global/selectors';
import { formatDateTime, formatRelativeAge } from '../../../util/localization/dateFormat';
import { getServerTime } from '../../../util/serverTime';

import useFlag from '../../../hooks/useFlag';
import useHistoryBack from '../../../hooks/useHistoryBack';
import useLang from '../../../hooks/useLang';
import useLastCallback from '../../../hooks/useLastCallback';

import Avatar from '../../common/Avatar';
import CalendarModal from '../../common/CalendarModal';
import Island, { IslandDescription, IslandTitle } from '../../gili/layout/Island';
import Row, { RowDividerInset, RowIcon } from '../../gili/layout/Row';
import Switch from '../../gili/primitives/Switch';
import Button from '../../ui/Button';
import ConfirmDialog from '../../ui/ConfirmDialog';
import FloatingActionButton from '../../ui/FloatingActionButton';
import InputText from '../../ui/InputText';
import TextArea from '../../ui/TextArea';

import styles from './ManageChannelDraft.module.scss';

type OwnProps = {
  chatId: string;
  isActive: boolean;
  onScreenSelect: (screen: ManagementScreens) => void;
  onClose: NoneToVoidFunction;
};

type StateProps = {
  draft?: ApiChannelDraft;
  usersById: Record<string, ApiUser>;
};

const MIN_SCHEDULE_DELAY = 60;

const ManageChannelDraft = ({
  chatId,
  isActive,
  draft,
  usersById,
  onScreenSelect,
  onClose,
}: OwnProps & StateProps) => {
  const {
    saveChannelDraft, deleteChannelDraft, addChannelDraftComment, publishChannelDraft,
  } = getActions();
  const lang = useLang();

  const [text, setText] = useState(draft?.text.text || '');
  const [isReady, setIsReady] = useState(draft?.state === 'ready');
  const [comment, setComment] = useState('');
  const [isDeleteDialogOpen, openDeleteDialog, closeDeleteDialog] = useFlag();
  const [isCalendarOpen, openCalendar, closeCalendar] = useFlag();

  useHistoryBack({
    isActive,
    onBack: onClose,
  });

  const savedText = draft?.text.text;
  const savedState = draft?.state;

  // Picks up changes saved from this screen and edits made by other admins
  useEffect(() => {
    setText(savedText || '');
    setIsReady(savedState === 'ready');
  }, [draft?.id, draft?.editDate, savedText, savedState]);

  const isDirty = !draft || text !== draft.text.text || isReady !== (draft.state === 'ready');
  const canSave = isDirty && Boolean(text.trim());
  const canPublish = Boolean(draft) && !isDirty && Boolean(text.trim());

  const handleSave = useLastCallback(() => {
    if (!canSave) return;
    saveChannelDraft({
      chatId,
      draftId: draft?.id,
      text: { text: text.trim() },
      state: isReady ? 'ready' : 'inProgress',
    });
  });

  const handleTextChange = useLastCallback((e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setText(e.target.value);
  });

  const handleReadyToggle = useLastCallback(() => {
    setIsReady((current) => !current);
  });

  const handleCommentChange = useLastCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    setComment(e.target.value);
  });

  const handleSendComment = useLastCallback(() => {
    const trimmed = comment.trim();
    if (!draft || !trimmed) return;
    addChannelDraftComment({ chatId, draftId: draft.id, text: trimmed });
    setComment('');
  });

  const handleCommentKeyDown = useLastCallback((e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendComment();
    }
  });

  const handlePublish = useLastCallback(() => {
    if (!draft || !canPublish) return;
    publishChannelDraft({ chatId, draftId: draft.id });
    onScreenSelect(ManagementScreens.ChannelDrafts);
  });

  const handleSchedule = useLastCallback((date: Date) => {
    if (!draft) return;
    closeCalendar();
    publishChannelDraft({ chatId, draftId: draft.id, scheduledAt: Math.round(date.getTime() / 1000) });
    onScreenSelect(ManagementScreens.ChannelDrafts);
  });

  const handleDelete = useLastCallback(() => {
    closeDeleteDialog();
    if (!draft) return;
    deleteChannelDraft({ chatId, draftId: draft.id });
    onScreenSelect(ManagementScreens.ChannelDrafts);
  });

  const meta = useMemo(() => {
    if (!draft) return undefined;
    const author = getUserFirstOrLastName(lang, usersById[draft.authorId]) || '';
    const editor = getUserFirstOrLastName(lang, usersById[draft.lastEditorId]) || '';
    return lang('ChannelDraftMeta', {
      author,
      date: formatDateTime(lang, new Date(draft.date * 1000), { date: 'short', time: 'short' }),
      editor,
      time: formatRelativeAge(lang, new Date(draft.editDate * 1000)),
    });
  }, [draft, lang, usersById]);

  return (
    <div className="Management">
      <div className="panel-content custom-scroll">
        <Island>
          <div className="settings-edit">
            <TextArea
              id="channel-draft-text"
              label={lang('ChannelDraftText')}
              value={text}
              onChange={handleTextChange}
              noReplaceNewlines
            />
          </div>
          <Row
            before={<RowIcon name="check" />}
            title={lang('ChannelDraftReadyToggle')}
            after={<Switch id="channel-draft-ready" checked={isReady} />}
            dividerInset={RowDividerInset.IconCompact}
            ripple
            onClick={handleReadyToggle}
          />
        </Island>
        <IslandDescription dir="auto">{meta || lang('ChannelDraftNewInfo')}</IslandDescription>

        {draft && (
          <>
            <IslandTitle className={styles.sectionTitle}>
              {lang('ChannelDraftComments', { count: draft.comments.length }, { pluralValue: draft.comments.length })}
            </IslandTitle>
            <Island>
              {draft.comments.map((item) => {
                const author = usersById[item.authorId];
                return (
                  <div key={item.id} className={styles.comment}>
                    <Avatar size="small" peer={author} />
                    <div className={styles.commentBody}>
                      <div className={styles.commentHeader}>
                        <span className={styles.commentAuthor}>{getUserFirstOrLastName(lang, author)}</span>
                        <span className={styles.commentTime}>
                          {formatRelativeAge(lang, new Date(item.date * 1000))}
                        </span>
                      </div>
                      <div className={styles.commentText} dir="auto">{item.text}</div>
                    </div>
                  </div>
                );
              })}
              <div className={styles.commentInput}>
                <InputText
                  id="channel-draft-comment"
                  placeholder={lang('ChannelDraftCommentPlaceholder')}
                  value={comment}
                  onChange={handleCommentChange}
                  onKeyDown={handleCommentKeyDown}
                  noMargin
                />
                <Button
                  round
                  color="translucent"
                  size="smaller"
                  iconName="send"
                  ariaLabel={lang('ChannelDraftCommentSend')}
                  disabled={!comment.trim()}
                  onClick={handleSendComment}
                />
              </div>
            </Island>

            <Island className={styles.actions}>
              <Row
                before={<RowIcon name="send" />}
                title={lang('ChannelDraftPublish')}
                dividerInset={RowDividerInset.IconRegular}
                tone="primary"
                ripple
                disabled={!canPublish}
                onClick={handlePublish}
              />
              <Row
                before={<RowIcon name="schedule" />}
                title={lang('ChannelDraftSchedule')}
                dividerInset={RowDividerInset.IconRegular}
                ripple
                disabled={!canPublish}
                onClick={openCalendar}
              />
              <Row
                before={<RowIcon name="delete" />}
                title={lang('ChannelDraftDelete')}
                dividerInset={RowDividerInset.IconRegular}
                tone="destructive"
                ripple
                onClick={openDeleteDialog}
              />
            </Island>
            {isDirty && <IslandDescription>{lang('ChannelDraftSaveFirst')}</IslandDescription>}
          </>
        )}
      </div>
      <FloatingActionButton
        isShown={canSave}
        onClick={handleSave}
        ariaLabel={lang('Save')}
        iconName="check"
      />
      <ConfirmDialog
        isOpen={isDeleteDialogOpen}
        onClose={closeDeleteDialog}
        text={lang('ChannelDraftDeleteConfirm')}
        confirmLabel={lang('ChannelDraftDelete')}
        confirmHandler={handleDelete}
        confirmIsDestructive
      />
      <CalendarModal
        isOpen={isCalendarOpen}
        isFutureMode
        withTimePicker
        minAt={(getServerTime() + MIN_SCHEDULE_DELAY) * 1000}
        submitButtonLabel={lang('ChannelDraftSchedule')}
        onClose={closeCalendar}
        onSubmit={handleSchedule}
      />
    </div>
  );
};

export default memo(withGlobal<OwnProps>(
  (global, { chatId }): Complete<StateProps> => {
    const { openedDraftId } = selectTabState(global).management.byChatId[chatId] || {};
    const draft = openedDraftId
      ? global.channelDrafts.byChatId[chatId]?.find(({ id }) => id === openedDraftId)
      : undefined;

    return {
      draft,
      usersById: global.users.byId,
    };
  },
)(ManageChannelDraft));
