import { memo, useState } from '../../../lib/teact/teact';
import { withGlobal } from '../../../global';

import type { ApiChannelDraftMedia, ApiChat } from '../../../api/types';

import { selectChat } from '../../../global/selectors';
import buildClassName from '../../../util/buildClassName';
import { formatTime } from './helpers';

import useLang from '../../../hooks/useLang';

import Avatar from '../../common/Avatar';
import Icon from '../../common/icons/Icon';

import styles from './ChannelWorkspace.module.scss';

type OwnProps = {
  chatId: string;
  text: string;
  media: ApiChannelDraftMedia[];
  date: number;
};

type StateProps = {
  chat?: ApiChat;
};

type Device = 'phone' | 'desktop';

const URL_REGEX = /(https?:\/\/[^\s]+|(?:[\w-]+\.)+[a-z]{2,}\/[^\s]*)/g;

const DraftPreview = ({
  chat, text, media, date,
}: OwnProps & StateProps) => {
  const lang = useLang();
  const [device, setDevice] = useState<Device>('phone');
  const [isDark, setIsDark] = useState(false);

  function renderText() {
    return text.split(URL_REGEX).map((part, index) => (
      index % 2 ? <span className={styles.previewLink}>{part}</span> : part
    ));
  }

  function renderMedia() {
    if (!media.length) return undefined;
    const [first, ...rest] = media;
    return (
      <div className={buildClassName(styles.previewAlbum, media.length > 1 && styles.previewAlbumGrid)}>
        <div className={styles.previewAlbumMain} style={`aspect-ratio: ${first.width} / ${first.height}`}>
          {renderMediaItem(first)}
        </div>
        {Boolean(rest.length) && (
          <div className={styles.previewAlbumRest}>
            {rest.slice(0, 3).map(renderMediaItem)}
          </div>
        )}
      </div>
    );
  }

  function renderMediaItem(item: ApiChannelDraftMedia) {
    return item.type === 'video'
      ? <video key={item.id} src={item.url} muted autoPlay loop playsInline />
      : <img key={item.id} src={item.url} alt="" />;
  }

  return (
    <div className={styles.previewPane}>
      <div className={styles.previewToolbar}>
        <div className={styles.segmented}>
          {(['phone', 'desktop'] as Device[]).map((item) => (
            <button
              key={item}
              type="button"
              className={buildClassName(styles.segment, device === item && styles.segmentActive)}
              onClick={() => setDevice(item)}
            >
              {lang(item === 'phone' ? 'ChannelDraftPreviewPhone' : 'ChannelDraftPreviewDesktop')}
            </button>
          ))}
        </div>
        <button
          type="button"
          className={buildClassName(styles.pillButton, isDark && styles.pillButtonActive)}
          onClick={() => setIsDark(!isDark)}
        >
          <Icon name="darkmode" />
          {lang('ChannelDraftPreviewDark')}
        </button>
      </div>
      <div
        className={buildClassName(
          styles.previewDevice,
          device === 'desktop' && styles.previewDesktop,
          isDark && styles.previewDark,
        )}
      >
        <div className={styles.previewHeader}>
          {chat && <Avatar size="small" peer={chat} />}
          <div>
            <div className={styles.previewTitle}>{chat?.title}</div>
            <div className={styles.previewSubtitle}>
              {chat?.membersCount
                ? lang('Subscribers', { count: chat.membersCount }, { pluralValue: chat.membersCount })
                : undefined}
            </div>
          </div>
        </div>
        <div className={styles.previewChat}>
          <div className={styles.previewBubble}>
            {renderMedia()}
            <div className={styles.previewBubbleBody}>
              <div className={styles.previewAuthor}>{chat?.title}</div>
              <div className={styles.previewText} dir="auto">{renderText()}</div>
              <div className={styles.previewMeta}>
                <Icon name="eye" />
                1
                <span>{formatTime(new Date(date * 1000))}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default memo(withGlobal<OwnProps>(
  (global, { chatId }): Complete<StateProps> => ({
    chat: selectChat(global, chatId),
  }),
)(DraftPreview));
