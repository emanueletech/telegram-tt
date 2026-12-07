import { memo, useMemo } from '../../../lib/teact/teact';
import { getActions, withGlobal } from '../../../global';

import type {
  ApiChannelDraft, ApiChat, ApiMessage, ApiUser,
} from '../../../api/types';
import type { TabState } from '../../../global/types';
import type { ChannelWorkspaceView } from '../../../types';

import { selectChat, selectChatFullInfo, selectChatScheduledMessages } from '../../../global/selectors';
import buildClassName from '../../../util/buildClassName';

import useLang from '../../../hooks/useLang';
import useLastCallback from '../../../hooks/useLastCallback';

import Avatar from '../../common/Avatar';
import Icon from '../../common/icons/Icon';
import Button from '../../ui/Button';
import DraftEditor from './DraftEditor';
import WorkspaceBoard from './WorkspaceBoard';
import WorkspaceCalendar from './WorkspaceCalendar';
import Modal, { ModalCloseButton } from '@gili/modal/Modal';

import styles from './ChannelWorkspace.module.scss';

export type OwnProps = {
  modal: NonNullable<TabState['channelWorkspace']>;
  isOpen: boolean;
};

type StateProps = {
  chat?: ApiChat;
  drafts: ApiChannelDraft[];
  scheduledById?: Record<number, ApiMessage>;
  usersById: Record<string, ApiUser>;
  adminIds: string[];
  currentUserId?: string;
};

const VIEWS: ChannelWorkspaceView[] = ['board', 'calendar'];

const ChannelWorkspaceModal = ({
  modal,
  isOpen,
  chat,
  drafts,
  scheduledById,
  usersById,
  adminIds,
  currentUserId,
}: OwnProps & StateProps) => {
  const { closeChannelWorkspace, setChannelWorkspaceView, openChannelDraft } = getActions();
  const lang = useLang();
  const { chatId, view, openedDraftId, isCreatingDraft } = modal;

  const scheduledPosts = useMemo(() => (
    Object.values(scheduledById || {}).sort((a, b) => a.date - b.date)
  ), [scheduledById]);

  const openedDraft = openedDraftId ? drafts.find(({ id }) => id === openedDraftId) : undefined;
  const isEditorOpen = Boolean(openedDraft || isCreatingDraft);

  const handleClose = useLastCallback(() => {
    closeChannelWorkspace();
  });

  const handleNewDraft = useLastCallback(() => {
    openChannelDraft({ isNew: true });
  });

  const commonProps = {
    chatId,
    drafts,
    usersById,
    scheduledPosts,
  };

  return (
    <Modal
      isOpen={isOpen}
      width="wide"
      height="tall"
      dialogClassName={styles.dialog}
      contentClassName={styles.content}
      noScrollable
      noContentInlinePadding
      ariaLabel={lang('ChannelWorkspace')}
      onClose={handleClose}
    >
      <div className={styles.root}>
        <header className={styles.header}>
          <ModalCloseButton />
          <div className={styles.headerTitle}>
            {chat && <Avatar size="small" peer={chat} />}
            <div>
              <h2 className={styles.title}>{lang('ChannelWorkspace')}</h2>
              <div className={styles.headerSubtitle}>{chat?.title}</div>
            </div>
          </div>
          <div className={styles.segmented} role="tablist">
            {VIEWS.map((item) => (
              <button
                key={item}
                type="button"
                role="tab"
                aria-selected={view === item}
                className={buildClassName(styles.segment, view === item && styles.segmentActive)}
                onClick={() => setChannelWorkspaceView({ view: item })}
              >
                <Icon name={item === 'board' ? 'task-list' : 'calendar'} />
                {lang(item === 'board' ? 'ChannelWorkspaceBoard' : 'ChannelWorkspaceCalendar')}
              </button>
            ))}
          </div>
          <Button className={styles.newButton} size="smaller" pill onClick={handleNewDraft}>
            <Icon name="add" />
            {lang('ChannelDraftNew')}
          </Button>
        </header>
        <div className={styles.stage}>
          <div key={view} className={buildClassName(styles.view, isEditorOpen && styles.viewBehind)}>
            {view === 'board' ? (
              <WorkspaceBoard {...commonProps} />
            ) : (
              <WorkspaceCalendar {...commonProps} />
            )}
          </div>
          {isEditorOpen && currentUserId && (
            <DraftEditor
              key={openedDraft?.id || 'new'}
              chatId={chatId}
              draft={openedDraft}
              usersById={usersById}
              adminIds={adminIds}
              currentUserId={currentUserId}
            />
          )}
        </div>
      </div>
    </Modal>
  );
};

export default memo(withGlobal<OwnProps>(
  (global, { modal }): Complete<StateProps> => {
    const { chatId } = modal;
    const adminMembers = selectChatFullInfo(global, chatId)?.adminMembersById;

    return {
      chat: selectChat(global, chatId),
      drafts: global.channelDrafts.byChatId[chatId] || [],
      scheduledById: selectChatScheduledMessages(global, chatId),
      usersById: global.users.byId,
      adminIds: Object.keys(adminMembers || {}),
      currentUserId: global.currentUserId,
    };
  },
)(ChannelWorkspaceModal));
