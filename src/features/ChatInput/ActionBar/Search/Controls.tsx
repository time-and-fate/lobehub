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
import { aiModelSelectors, aiProviderSelectors, useAiInfraStore } from '@/store/aiInfra';
import { densityTokens } from '@/styles/density.stylex';
import { type SearchMode } from '@/types/search';

import { useAgentId } from '../../hooks/useAgentId';
import { useEffectiveModel } from '../../hooks/useEffectiveModel';
import { useUpdateAgentConfig } from '../../hooks/useUpdateAgentConfig';
import FCSearchModel from './FCSearchModel';
import ModelBuiltinSearch, { useIsModelSearchLocked } from './ModelBuiltinSearch';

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

export const useSearchAdvancedVisibility = () => {
  const agentId = useAgentId();
  const { model, provider } = useEffectiveModel(agentId);

  const supportFC = useAiInfraStore(aiModelSelectors.isModelSupportToolUse(model, provider));
  const isProviderHasBuiltinSearchConfig = useAiInfraStore(
    aiProviderSelectors.isProviderHasBuiltinSearchConfig(provider),
  );
  const isModelHasBuiltinSearchConfig = useAiInfraStore(
    aiModelSelectors.isModelHasBuiltinSearchConfig(model, provider),
  );
  const modelBuiltinSearchImpl = useAiInfraStore(
    aiModelSelectors.modelBuiltinSearchImpl(model, provider),
  );
  const isModelSearchLocked = useIsModelSearchLocked(model, provider);

  // The model's own search is a switch of its own (self-use branch). It is
  // offered whenever the model or its provider has one to use, whether or not
  // the web browsing tool is on; a model that cannot stop searching shows it
  // locked (see `ModelBuiltinSearch`).
  const showModelBuiltinSearch =
    isModelSearchLocked || isModelHasBuiltinSearchConfig || isProviderHasBuiltinSearchConfig;

  // The helper model serves the web browsing tool, which is the other switch: the
  // model's own search being on does not put the tool away.
  const showFCSearchModel = !supportFC && (!modelBuiltinSearchImpl || !isModelSearchLocked);

  return {
    hasControls: showModelBuiltinSearch || showFCSearchModel,
    showFCSearchModel,
    showModelBuiltinSearch,
  };
};

/**
 * The settings of the web browsing capability row: the model's own search, a
 * switch independent of the row's on/off (self-use branch), and the model that
 * runs the function-calling search. Extracted so both the Tools popover and the
 * agent Tools settings page can host it cleanly.
 */
export const SearchAdvancedControls = memo<{ showDivider?: boolean }>(({ showDivider = true }) => {
  const { allowed: canCreate } = usePermission('create_content');
  const { hasControls, showFCSearchModel, showModelBuiltinSearch } = useSearchAdvancedVisibility();

  if (!hasControls) return null;

  return (
    <>
      {showDivider && <Divider style={{ margin: 0 }} />}
      {showModelBuiltinSearch && <ModelBuiltinSearch disabled={!canCreate} />}
      {showFCSearchModel && <FCSearchModel disabled={!canCreate} />}
    </>
  );
});

SearchAdvancedControls.displayName = 'SearchAdvancedControls';

const Controls = memo(() => {
  const { t } = useTranslation('chat');

  // The web browsing tool, which every model can do without: a model that
  // cannot stop searching keeps searching with the tool off, and says so in the
  // settings below.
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
