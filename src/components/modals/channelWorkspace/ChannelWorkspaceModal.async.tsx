import type { OwnProps } from './ChannelWorkspaceModal';

import { Bundles } from '../../../util/moduleLoader';

import useModuleLoader from '../../../hooks/useModuleLoader';

const ChannelWorkspaceModalAsync = (props: OwnProps) => {
  const { isOpen } = props;
  const ChannelWorkspaceModal = useModuleLoader(Bundles.Extra, 'ChannelWorkspaceModal', !isOpen);

  return ChannelWorkspaceModal ? <ChannelWorkspaceModal {...props} /> : undefined;
};

export default ChannelWorkspaceModalAsync;
