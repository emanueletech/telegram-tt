import { memo, useEffect, useRef } from '../../../lib/teact/teact';

import type { StatisticsGraph } from '../../../api/types';

import ensureLovelyChart from '../../../lib/lovelyChartWithStyles';

import useStatisticsCharts from '../../right/statistics/hooks/useStatisticsCharts';

import styles from './PostInsightsModal.module.scss';

type OwnProps = {
  graph: StatisticsGraph;
  title: string;
};

const PostInsightsChart = ({ graph, title }: OwnProps) => {
  const ref = useRef<HTMLDivElement>();
  const { addChart, destroyCharts } = useStatisticsCharts();

  useEffect(() => {
    let isCancelled = false;
    void ensureLovelyChart().then((LovelyChart) => {
      if (isCancelled || !ref.current) return;
      addChart(new LovelyChart(ref.current, { ...graph, title, ariaLabel: title }));
    });

    return () => {
      isCancelled = true;
      destroyCharts();
    };
  }, [graph, title, addChart, destroyCharts]);

  return <div ref={ref} className={styles.chart} />;
};

export default memo(PostInsightsChart);
