import { memo } from '../../../lib/teact/teact';
import { getActions } from '../../../global';

import { formatIntegerCompact } from '../../../util/text/textFormat';

import useLang from '../../../hooks/useLang';
import useLastCallback from '../../../hooks/useLastCallback';

import Icon from '../../common/icons/Icon';

import styles from './PostInsightsChip.module.scss';

type OwnProps = {
  chatId: string;
  messageId: number;
  clicks: number;
};

/** Shows admins how many times the links of a post were opened, and opens its insights */
const PostInsightsChip = ({ chatId, messageId, clicks }: OwnProps) => {
  const { openPostInsights } = getActions();
  const lang = useLang();

  const handleClick = useLastCallback((e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    openPostInsights({ chatId, messageId });
  });

  return (
    <button type="button" className={styles.root} onClick={handleClick}>
      <Icon name="link" className={styles.icon} />
      {lang('PostInsightsChip', { count: formatIntegerCompact(lang, clicks) }, { pluralValue: clicks })}
      <Icon name="next" className={styles.arrow} />
    </button>
  );
};

export default memo(PostInsightsChip);
