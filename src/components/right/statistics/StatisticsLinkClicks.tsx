import { memo, useMemo } from '../../../lib/teact/teact';

import type { ApiPostLinkClicks } from '../../../api/types';
import type { LinkClicksOverview } from './StatisticsOverview';

import { getUrlDisplayPath } from '../../../util/featurePreview/linkClicks';
import { formatInteger } from '../../../util/text/textFormat';

import useLang from '../../../hooks/useLang';

import Icon from '../../common/icons/Icon';
import Island, { IslandDescription, IslandTitle } from '../../gili/layout/Island';
import StatisticsOverview from './StatisticsOverview';

import styles from './StatisticsLinkClicks.module.scss';

type OwnProps = {
  linkClicks: ApiPostLinkClicks;
  viewsCount?: number;
};

const StatisticsLinkClicks = ({ linkClicks, viewsCount }: OwnProps) => {
  const lang = useLang();
  const { clicks, uniqueClicks, links } = linkClicks;

  const overview = useMemo<LinkClicksOverview>(() => {
    const total = viewsCount || 0;
    return {
      clicks,
      uniqueClicks,
      linksCount: links.length,
      clickThroughRate: {
        part: uniqueClicks,
        total,
        percentage: total ? ((uniqueClicks / total) * 100).toFixed(1) : '0',
      },
    };
  }, [clicks, uniqueClicks, links.length, viewsCount]);

  const maxClicks = links.reduce((max, link) => Math.max(max, link.clicks), 0);

  return (
    <div className={styles.root}>
      <IslandTitle>{lang('StatsLinkClicks')}</IslandTitle>
      <Island>
        <StatisticsOverview statistics={overview} type="linkClicks" />
        <div className={styles.links}>
          {links.map(({ url, clicks: linkClicksCount }) => {
            const share = clicks ? Math.round((linkClicksCount / clicks) * 100) : 0;
            const barWidth = maxClicks ? (linkClicksCount / maxClicks) * 100 : 0;

            return (
              <div key={url} className={styles.link} title={url}>
                <div className={styles.icon}>
                  <Icon name="link" />
                </div>
                <div className={styles.body}>
                  <div className={styles.url} dir="ltr">{getUrlDisplayPath(url)}</div>
                  <div className={styles.bottom}>
                    <div className={styles.bar}>
                      <div className={styles.barFill} style={`width: ${barWidth}%`} />
                    </div>
                    <span className={styles.count}>{formatInteger(linkClicksCount)}</span>
                    <span className={styles.share}>{lang('StatsLinkClicksShare', { percent: share })}</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </Island>
      <IslandDescription>{lang('StatsLinkClicksDescription')}</IslandDescription>
    </div>
  );
};

export default memo(StatisticsLinkClicks);
