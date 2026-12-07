import { memo, useMemo } from '../../../lib/teact/teact';
import { getActions, getGlobal, withGlobal } from '../../../global';

import type { ApiChat, ApiMessage } from '../../../api/types';
import type { TabState } from '../../../global/types';

import { selectChat, selectChatMessages, selectWebPageFromMessage } from '../../../global/selectors';
import buildClassName from '../../../util/buildClassName';
import { getUrlDisplayPath } from '../../../util/featurePreview/linkClicks';
import { formatDateTime } from '../../../util/localization/dateFormat';
import { formatInteger, formatIntegerCompact } from '../../../util/text/textFormat';
import { buildPostInsights } from './buildPostInsights';

import useLang from '../../../hooks/useLang';
import useLastCallback from '../../../hooks/useLastCallback';

import Avatar from '../../common/Avatar';
import Icon from '../../common/icons/Icon';
import AnimatedNumber from './AnimatedNumber';
import PostInsightsChart from './PostInsightsChart';
import Modal, { ModalCloseButton } from '@gili/modal/Modal';

import styles from './PostInsightsModal.module.scss';

export type OwnProps = {
  modal: NonNullable<TabState['postInsights']>;
  isOpen: boolean;
};

type StateProps = {
  chat?: ApiChat;
  message?: ApiMessage;
  messagesById?: Record<number, ApiMessage>;
};

const DONUT_RADIUS = 42;
const DONUT_LENGTH = 2 * Math.PI * DONUT_RADIUS;

const PostInsightsModal = ({
  modal, isOpen, chat, message, messagesById,
}: OwnProps & StateProps) => {
  const { closePostInsights, openPostInsights } = getActions();
  const lang = useLang();

  const insights = useMemo(() => {
    if (!message) return undefined;
    const global = getGlobal();
    return buildPostInsights(
      message,
      Object.values(messagesById || {}),
      (item) => selectWebPageFromMessage(global, item),
    );
  }, [message, messagesById]);

  const handleClose = useLastCallback(() => {
    closePostInsights();
  });

  const formatCount = useLastCallback((value: number) => formatInteger(Math.round(value)));
  const formatPercent = useLastCallback((value: number) => `${value.toFixed(1)}%`);
  const formatDelta = useLastCallback((value: number) => `${value >= 0 ? '+' : '−'}${Math.abs(Math.round(value))}%`);

  function renderContent() {
    if (!message || !insights) return undefined;
    const {
      views, linkClicks, averageClicks, topPosts,
    } = insights;
    const { clicks, uniqueClicks, links } = linkClicks;
    const fromForwards = linkClicks.clicksFromForwards || 0;
    const fromChannel = clicks - fromForwards;
    const clickThroughRate = views ? (uniqueClicks / views) * 100 : 0;
    const delta = averageClicks ? ((clicks - averageClicks) / averageClicks) * 100 : undefined;
    const maxLinkClicks = Math.max(...links.map((link) => link.clicks));
    const maxTopClicks = topPosts[0]?.clicks || 1;
    const channelArc = clicks ? (fromChannel / clicks) * DONUT_LENGTH : 0;

    const tiles = [
      { key: 'views', icon: 'eye', label: lang('PostInsightsViews'), value: views, format: formatCount },
      { key: 'clicks', icon: 'link', label: lang('PostInsightsClicks'), value: clicks, format: formatCount },
      {
        key: 'ctr', icon: 'stats', label: lang('PostInsightsCtr'), value: clickThroughRate, format: formatPercent,
      },
    ] as const;

    return (
      <div key={message.id} className={styles.body}>
        <div className={styles.tiles}>
          {tiles.map((tile, index) => (
            <div key={tile.key} className={styles.tile} style={`--stagger: ${index}`}>
              <Icon name={tile.icon} className={styles.tileIcon} />
              <div className={styles.tileValue}>
                <AnimatedNumber value={tile.value} format={tile.format} delay={index * 80} />
              </div>
              <div className={styles.tileLabel}>{tile.label}</div>
            </div>
          ))}
          {delta !== undefined && (
            <div
              className={buildClassName(styles.tile, delta >= 0 ? styles.tilePositive : styles.tileNegative)}
              style="--stagger: 3"
            >
              <Icon name={delta >= 0 ? 'up' : 'down'} className={styles.tileIcon} />
              <div className={styles.tileValue}>
                <AnimatedNumber value={delta} format={formatDelta} delay={240} />
              </div>
              <div className={styles.tileLabel}>{lang('PostInsightsVsAverage')}</div>
            </div>
          )}
        </div>

        <div className={styles.columns}>
          <div className={styles.mainColumn}>
            <section className={styles.panel} style="--stagger: 4">
              <h3 className={styles.panelTitle}>{lang('PostInsightsLinks')}</h3>
              {links.map((link, index) => (
                <div key={link.url} className={styles.link} title={link.url} style={`--stagger: ${index + 5}`}>
                  <div className={styles.linkIcon}><Icon name="link" /></div>
                  <div className={styles.linkBody}>
                    <div className={styles.linkTop}>
                      <span className={styles.linkUrl} dir="ltr">{getUrlDisplayPath(link.url)}</span>
                      <span className={styles.linkCount}>{formatInteger(link.clicks)}</span>
                    </div>
                    <div className={styles.bar}>
                      <div
                        className={styles.barFill}
                        style={`width: ${(link.clicks / maxLinkClicks) * 100}%; --stagger: ${index + 5}`}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </section>
            <section className={buildClassName(styles.panel, styles.chartPanel)} style="--stagger: 6">
              <PostInsightsChart key={message.id} graph={insights.graph} title={lang('PostInsightsByHour')} />
            </section>
          </div>

          <div className={styles.sideColumn}>
            <section className={styles.panel} style="--stagger: 5">
              <h3 className={styles.panelTitle}>{lang('PostInsightsSources')}</h3>
              <div className={styles.sources}>
                <svg className={styles.donut} viewBox="0 0 100 100" aria-hidden>
                  <circle className={styles.donutTrack} cx="50" cy="50" r={DONUT_RADIUS} />
                  <circle
                    className={buildClassName(styles.donutArc, styles.donutForwards)}
                    cx="50"
                    cy="50"
                    r={DONUT_RADIUS}
                    style={`--arc: ${DONUT_LENGTH}; --length: ${DONUT_LENGTH}`}
                  />
                  <circle
                    className={buildClassName(styles.donutArc, styles.donutChannel)}
                    cx="50"
                    cy="50"
                    r={DONUT_RADIUS}
                    style={`--arc: ${channelArc}; --length: ${DONUT_LENGTH}`}
                  />
                </svg>
                <div className={styles.donutCenter}>
                  <strong>{formatIntegerCompact(lang, clicks)}</strong>
                  <span>{lang('PostInsightsClicks')}</span>
                </div>
              </div>
              <div className={styles.legend}>
                <div className={styles.legendItem}>
                  <span className={buildClassName(styles.legendDot, styles.donutChannel)} />
                  {lang('PostInsightsFromChannel')}
                  <strong>{formatInteger(fromChannel)}</strong>
                </div>
                <div className={styles.legendItem}>
                  <span className={buildClassName(styles.legendDot, styles.donutForwards)} />
                  {lang('PostInsightsFromForwards')}
                  <strong>{formatInteger(fromForwards)}</strong>
                </div>
              </div>
            </section>

            <section className={styles.panel} style="--stagger: 7">
              <h3 className={styles.panelTitle}>{lang('PostInsightsTopPosts')}</h3>
              {topPosts.map((item, index) => {
                const isCurrent = item.message.id === message.id;
                return (
                  <button
                    key={item.message.id}
                    type="button"
                    className={buildClassName(styles.topPost, isCurrent && styles.topPostCurrent)}
                    style={`--stagger: ${index + 8}`}
                    onClick={() => !isCurrent && openPostInsights({ chatId: modal.chatId, messageId: item.message.id })}
                  >
                    <span className={styles.topRank}>{index + 1}</span>
                    <span className={styles.topBody}>
                      <span className={styles.topTitle}>{getFirstLine(item.message)}</span>
                      <span className={styles.bar}>
                        <span
                          className={styles.barFill}
                          style={`width: ${(item.clicks / maxTopClicks) * 100}%; --stagger: ${index + 8}`}
                        />
                      </span>
                    </span>
                    <span className={styles.topCount}>{formatIntegerCompact(lang, item.clicks)}</span>
                  </button>
                );
              })}
            </section>
          </div>
        </div>
      </div>
    );
  }

  return (
    <Modal
      isOpen={isOpen}
      width="wide"
      height="tall"
      dialogClassName={styles.dialog}
      contentClassName={styles.content}
      noScrollable
      noContentInlinePadding
      ariaLabel={lang('PostInsights')}
      onClose={handleClose}
    >
      <div className={styles.root}>
        <header className={styles.header}>
          <ModalCloseButton />
          {chat && <Avatar size="small" peer={chat} />}
          <div className={styles.headerText}>
            <h2 className={styles.title}>{lang('PostInsights')}</h2>
            {message && (
              <div key={message.id} className={styles.subtitle}>
                {`${getFirstLine(message)} · ${
                  formatDateTime(lang, new Date(message.date * 1000), { date: 'short', time: 'short' })}`}
              </div>
            )}
          </div>
        </header>
        <div className={styles.scroll}>{renderContent()}</div>
      </div>
    </Modal>
  );
};

function getFirstLine(message: ApiMessage) {
  return message.content.text?.text.split('\n').find((line) => line.trim()) || '';
}

export default memo(withGlobal<OwnProps>(
  (global, { modal }): Complete<StateProps> => {
    const { chatId, messageId } = modal;
    const messagesById = selectChatMessages(global, chatId);

    return {
      chat: selectChat(global, chatId),
      message: messagesById?.[messageId],
      messagesById,
    };
  },
)(PostInsightsModal));
