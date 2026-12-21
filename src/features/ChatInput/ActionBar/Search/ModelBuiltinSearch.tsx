import { Exa, Google } from '@lobehub/icons';
import { Flexbox, Icon, Switch } from '@lobehub/ui';
import { cssVar } from '@lobehub/ui/stylex/cssVar.stylex';
import * as stylex from '@stylexjs/stylex';
import { Search } from 'lucide-react';
import { memo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { ICON_SIZE } from '@/const/iconSize';
import { useAgentStore } from '@/store/agent';
import { chatConfigByIdSelectors } from '@/store/agent/selectors';
import { aiModelSelectors, aiProviderSelectors, useAiInfraStore } from '@/store/aiInfra';
import { densityTokens } from '@/styles/density.stylex';

import { useAgentId } from '../../hooks/useAgentId';
import { useEffectiveModel } from '../../hooks/useEffectiveModel';
import { useUpdateAgentConfig } from '../../hooks/useUpdateAgentConfig';

const styles = stylex.create({
  description: { fontSize: '12px', color: cssVar.colorTextDescription },
  title: {
    fontSize: densityTokens['--lobe-density-font-size'],
    fontWeight: 500,
    color: cssVar.colorText,
  },
});

interface SearchEngineIconProps {
  icon?: string;
}

const SearchEngineIcon = ({ icon }: SearchEngineIconProps) => {
  switch (icon) {
    case 'google': {
      return <Google.Avatar size={ICON_SIZE.sm} />;
    }

    case 'exa': {
      return <Exa.Avatar size={ICON_SIZE.sm} />;
    }

    default: {
      return <Icon icon={Search} size={ICON_SIZE.sm} />;
    }
  }
};

interface ModelBuiltinSearchProps {
  disabled?: boolean;
}

/** Whether the model or its provider searches on its own, so the switch cannot be turned off. */
export const useIsModelSearchLocked = (model: string, provider: string) =>
  useAiInfraStore(
    (s) =>
      aiModelSelectors.isModelBuiltinSearchInternal(model, provider)(s) ||
      aiProviderSelectors.providerConfigById(provider)(s)?.settings.searchMode === 'internal',
  );

/**
 * Whether the model's own search is used. On this branch (self-use) it is a
 * switch of its own: independent of the web browsing tool, whose on/off is the
 * capability row this control sits in, so both can be on at once.
 *
 * A model or provider whose search cannot be turned off shows the switch on and
 * locked, so switching the web browsing tool off never hides that it still
 * searches.
 */
const ModelBuiltinSearch = memo<ModelBuiltinSearchProps>(({ disabled }) => {
  const { t } = useTranslation('chat');
  const agentId = useAgentId();
  const { updateAgentChatConfig } = useUpdateAgentConfig();
  const { model, provider } = useEffectiveModel(agentId);
  const checked = useAgentStore((s) =>
    chatConfigByIdSelectors.getUseModelBuiltinSearchById(agentId)(s),
  );
  const locked = useIsModelSearchLocked(model, provider);

  const [isLoading, setLoading] = useState(false);
  const modelCard = useAiInfraStore(aiModelSelectors.getEnabledModelById(model, provider));

  return (
    <Flexbox
      horizontal
      align={'center'}
      gap={16}
      padding={8}
      style={{
        cursor: disabled || locked ? 'not-allowed' : 'pointer',
        opacity: disabled ? 0.5 : undefined,
        userSelect: 'none',
      }}
      onClick={async () => {
        if (disabled || locked) return;
        setLoading(true);
        await updateAgentChatConfig({ useModelBuiltinSearch: !checked });
        setLoading(false);
      }}
    >
      <Flexbox flex={1} gap={4} style={{ minWidth: 100 }}>
        <Flexbox horizontal align={'center'} gap={8}>
          <SearchEngineIcon icon={modelCard?.settings?.searchProvider} />
          <div {...stylex.props(styles.title)}>{t('search.mode.useModelBuiltin')}</div>
        </Flexbox>
        <div {...stylex.props(styles.description)}>
          {t(locked ? 'search.mode.useModelBuiltin.locked' : 'search.mode.useModelBuiltin.desc')}
        </div>
      </Flexbox>
      <Switch
        checked={locked || checked}
        disabled={disabled || locked}
        loading={isLoading}
        size={'small'}
      />
    </Flexbox>
  );
});
export default ModelBuiltinSearch;
