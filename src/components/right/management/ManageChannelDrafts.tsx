import { memo, useEffect } from '../../../lib/teact/teact';
import { getActions, withGlobal } from '../../../global';

import type { ApiChannelDraft, ApiUser } from '../../../api/types';
import { ManagementScreens } from '../../../types';

import { getUserFirstOrLastName } from '../../../global/helpers';
import buildClassName from '../../../util/buildClassName';
import { formatRelativeAge } from '../../../util/localization/dateFormat';

import useHistoryBack from '../../../hooks/useHistoryBack';
import useLang from '../../../hooks/useLang';
import useLastCallback from '../../../hooks/useLastCallback';

import Avatar from '../../common/Avatar';
import Icon from '../../common/icons/Icon';
import Island, { IslandDescription } from '../../gili/layout/Island';
import Row, { RowDividerInset } from '../../gili/layout/Row';
import FloatingActionButton from '../../ui/FloatingActionButton';

import styles from './ManageChannelDrafts.module.scss';

type OwnProps = {
  chatId: string;
  isActive: boolean;
  onScreenSelect: (screen: ManagementScreens) => void;
  onClose: NoneToVoidFunction;
};

type StateProps = {
  drafts?: ApiChannelDraft[];
  usersById: Record<string, ApiUser>;
};

const ManageChannelDrafts = ({
  chatId,
  isActive,
  drafts,
  usersById,
  onScreenSelect,
  onClose,
}: OwnProps & StateProps) => {
  const { loadChannelDrafts, openChannelDraft } = getActions();
  const lang = useLang();

  useHistoryBack({
    isActive,
    onBack: onClose,
  });

  useEffect(() => {
    if (isActive) loadChannelDrafts({ chatId });
  }, [chatId, isActive]);

  const handleOpenDraft = useLastCallback((draftId?: string) => {
    openChannelDraft({ chatId, draftId });
    onScreenSelect(ManagementScreens.ChannelDraft);
  });

  const handleNewDraft = useLastCallback(() => {
    handleOpenDraft();
  });

  return (
    <div className="Management">
      <div className="panel-content custom-scroll">
        <div className={styles.hero}>
          <div className={styles.heroIcon}>
            <Icon name="document" />
          </div>
          <p className={styles.heroText}>{lang('ChannelDraftsInfo')}</p>
        </div>

        {drafts?.length ? (
          <Island>
            {drafts.map((draft) => {
              const editor = usersById[draft.lastEditorId];
              const title = draft.text.text.split('\n').find(Boolean) || lang('ChannelDraftUntitled');
              const isReady = draft.state === 'ready';

              return (
                <Row
                  key={draft.id}
                  before={<Avatar size="medium" peer={editor} />}
                  title={title}
                  titleDir="auto"
                  titleClassName={styles.title}
                  subtitle={(
                    <span className={styles.subtitle}>
                      <span className={buildClassName(styles.state, isReady && styles.ready)}>
                        {lang(isReady ? 'ChannelDraftStateReady' : 'ChannelDraftStateInProgress')}
                      </span>
                      <span className={styles.subtitleText}>
                        {lang('ChannelDraftEditedBy', {
                          user: getUserFirstOrLastName(lang, editor) || '',
                          time: formatRelativeAge(lang, new Date(draft.editDate * 1000)),
                        })}
                      </span>
                    </span>
                  )}
                  after={draft.comments.length ? (
                    <span className={styles.comments}>
                      <Icon name="comments" />
                      {draft.comments.length}
                    </span>
                  ) : undefined}
                  dividerInset={RowDividerInset.Preview}
                  ripple
                  onClick={() => handleOpenDraft(draft.id)}
                />
              );
            })}
          </Island>
        ) : (
          <IslandDescription className={styles.empty}>{lang('ChannelDraftsEmpty')}</IslandDescription>
        )}
      </div>
      <FloatingActionButton
        isShown={isActive}
        onClick={handleNewDraft}
        ariaLabel={lang('ChannelDraftNew')}
        iconName="add"
      />
    </div>
  );
};

export default memo(withGlobal<OwnProps>(
  (global, { chatId }): Complete<StateProps> => ({
    drafts: global.channelDrafts.byChatId[chatId],
    usersById: global.users.byId,
  }),
)(ManageChannelDrafts));
