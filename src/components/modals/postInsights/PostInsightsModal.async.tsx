import type { OwnProps } from './PostInsightsModal';

import { Bundles } from '../../../util/moduleLoader';

import useModuleLoader from '../../../hooks/useModuleLoader';

const PostInsightsModalAsync = (props: OwnProps) => {
  const { isOpen } = props;
  const PostInsightsModal = useModuleLoader(Bundles.Extra, 'PostInsightsModal', !isOpen);

  return PostInsightsModal ? <PostInsightsModal {...props} /> : undefined;
};

export default PostInsightsModalAsync;
