import { Center, Divider, Flexbox, Icon } from '@lobehub/ui';
import { GlobeOffIcon } from '@lobehub/ui/icons';
import { cssVar } from '@lobehub/ui/stylex/cssVar.stylex';
import * as stylex from '@stylexjs/stylex';
import { type LucideIcon } from 'lucide-react';
import { SparkleIcon } from 'lucide-react';
import { memo } from 'react';
import { useTranslation } from 'react-i18next';

import { usePermission } from '@/hooks/usePermission';
import { useAgentStore } from '@/store/agent';
import { chatConfigByIdSelectors } from '@/store/agent/selectors';
import { aiModelSelectors, useAiInfraStore } from '@/store/aiInfra';
import { densityTokens } from '@/styles/density.stylex';
import { type SearchMode } from '@/types/search';

import { useAgentId } from '../../hooks/useAgentId';
import { useEffectiveModel } from '../../hooks/useEffectiveModel';
import { useUpdateAgentConfig } from '../../hooks/useUpdateAgentConfig';
import FCSearchModel from './FCSearchModel';

const styles = stylex.create({
  active: { backgroundColor: cssVar.colorFillTertiary, backgroundImage: 'none' },
  description: { fontSize: '12px', color: cssVar.colorTextDescription },
  icon: {
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: cssVar.colorFillTertiary,
    borderRadius: cssVar.borderRadius,
    backgroundColor: cssVar.colorBgElevated,
    backgroundImage: 'none',
  },
  option: {
    cursor: 'pointer',
    width: '100%',
    paddingBlock: '8px',
    paddingInline: '8px',
    borderRadius: cssVar.borderRadius,
    transition: 'background-color 0.2s',
    backgroundColor: { 'default': null, ':hover': cssVar.colorFillTertiary },
    backgroundImage: { 'default': null, ':hover': 'none' },
  },
  title: {
    fontSize: densityTokens['--lobe-density-font-size'],
    fontWeight: 500,
    color: cssVar.colorText,
  },
});

interface NetworkOption {
  description: string;
  disable?: boolean;
  icon: LucideIcon;
  label: string;
  value: SearchMode;
}

const Item = memo<NetworkOption>(({ value, description, icon, label }) => {
  const agentId = useAgentId();
  const { updateAgentChatConfig } = useUpdateAgentConfig();
  const mode = useAgentStore((s) => chatConfigByIdSelectors.getSearchModeById(agentId)(s));
  const { allowed: canCreate } = usePermission('create_content');

  return (
    <Flexbox
      horizontal
      align={'flex-start'}
      className={stylex.props(styles.option, mode === value && styles.active).className}
      gap={12}
      key={value}
      style={{
        cursor: canCreate ? undefined : 'not-allowed',
        opacity: canCreate ? undefined : 0.5,
      }}
      onClick={async () => {
        if (!canCreate) return;
        await updateAgentChatConfig({ searchMode: value });
      }}
    >
      <Center className={stylex.props(styles.icon).className} flex={'none'} height={32} width={32}>
        <Icon icon={icon} />
      </Center>
      <Flexbox flex={1}>
        <div {...stylex.props(styles.title)}>{label}</div>
        <div {...stylex.props(styles.description)}>{description}</div>
      </Flexbox>
    </Flexbox>
  );
});

/**
 * Whether the web browsing capability row has a setting of its own: the helper
 * model that runs its searches when the chat model cannot call tools.
 *
 * `searchEnabled` is the row's own on/off — the helper model is offered only
 * while the web browsing tool is on. The search a model does on its own is a
 * row of its own (self-use branch, see `ModelBuiltinSearch`), so nothing of it
 * sits under the web browsing row.
 */
export const useSearchAdvancedVisibility = ({
  searchEnabled = true,
}: { searchEnabled?: boolean } = {}) => {
  const agentId = useAgentId();
  const { model, provider } = useEffectiveModel(agentId);

  const supportFC = useAiInfraStore(aiModelSelectors.isModelSupportToolUse(model, provider));

  const showFCSearchModel = searchEnabled && !supportFC;

  return { hasControls: showFCSearchModel, showFCSearchModel };
};

/**
 * The settings of the web browsing capability row: the model that runs its
 * function-calling searches. Extracted so both the Tools popover and the agent
 * Tools settings page can host it cleanly.
 */
export const SearchAdvancedControls = memo<{ searchEnabled?: boolean; showDivider?: boolean }>(
  ({ searchEnabled = true, showDivider = true }) => {
    const { allowed: canCreate } = usePermission('create_content');
    const { hasControls, showFCSearchModel } = useSearchAdvancedVisibility({ searchEnabled });

    if (!hasControls) return null;

    return (
      <>
        {showDivider && <Divider style={{ margin: 0 }} />}
        {showFCSearchModel && <FCSearchModel disabled={!canCreate} />}
      </>
    );
  },
);

SearchAdvancedControls.displayName = 'SearchAdvancedControls';

const Controls = memo(() => {
  const { t } = useTranslation('chat');

  // The web browsing tool, which every model can do without: a model that
  // searches on its own keeps searching with the tool off, and has a row of its
  // own for that switch.
  const options: NetworkOption[] = [
    {
      description: t('search.mode.off.desc'),
      icon: GlobeOffIcon,
      label: t('search.mode.off.title'),
      value: 'off',
    },
    {
      description: t('search.mode.auto.desc'),
      icon: SparkleIcon,
      label: t('search.mode.auto.title'),
      value: 'auto',
    },
  ];

  return (
    <Flexbox gap={4}>
      {options.map((option) => (
        <Item {...option} key={option.value} />
      ))}
      <SearchAdvancedControls />
    </Flexbox>
  );
});

export default Controls;
