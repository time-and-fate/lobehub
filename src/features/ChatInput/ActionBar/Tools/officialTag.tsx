import { Icon, Tag, Tooltip } from '@lobehub/ui';
import { BadgeCheck } from 'lucide-react';

/** The mark every LobeHub-authored row of the Tools popover carries. */
export const officialTag = (
  <Tooltip placement={'top'} title={'LobeHub'}>
    <Tag color={'success'} icon={<Icon icon={BadgeCheck} />} size={'small'} />
  </Tooltip>
);
