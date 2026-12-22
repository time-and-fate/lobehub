import { Flexbox } from '@lobehub/ui';
import { cssVar } from '@lobehub/ui/stylex/cssVar.stylex';
import * as stylex from '@stylexjs/stylex';
import { memo } from 'react';
import { useTranslation } from 'react-i18next';

import { useAgentStore } from '@/store/agent';
import { chatConfigByIdSelectors } from '@/store/agent/selectors';
import { aiModelSelectors, aiProviderSelectors, useAiInfraStore } from '@/store/aiInfra';
import type { AIProviderStoreState } from '@/store/aiInfra/initialState';

import { useAgentId } from '../../hooks/useAgentId';
import { useEffectiveModel } from '../../hooks/useEffectiveModel';

const styles = stylex.create({
  description: { fontSize: '12px', color: cssVar.colorTextDescription },
});

/** Whether the model or its provider searches on its own, so the switch cannot be turned off. */
const isModelSearchLocked = (model: string, provider: string) => (s: AIProviderStoreState) =>
  aiModelSelectors.isModelBuiltinSearchInternal(model, provider)(s) ||
  aiProviderSelectors.providerConfigById(provider)(s)?.settings.searchMode === 'internal';

/**
 * The row of the search a model does on its own (self-use branch), a switch
 * apart from the web browsing tool: whether the model or its provider has such
 * a search to offer, whether the agent turned it on, and whether it can be
 * turned off at all.
 */
export const useModelBuiltinSearchRow = () => {
  const agentId = useAgentId();
  const { model, provider } = useEffectiveModel(agentId);
  const locked = useAiInfraStore(isModelSearchLocked(model, provider));
  const offered = useAiInfraStore(
    (s) =>
      isModelSearchLocked(model, provider)(s) ||
      aiModelSelectors.isModelHasBuiltinSearchConfig(model, provider)(s) ||
      aiProviderSelectors.isProviderHasBuiltinSearchConfig(provider)(s),
  );
  const checked = useAgentStore((s) =>
    chatConfigByIdSelectors.getUseModelBuiltinSearchById(agentId)(s),
  );

  return { enabled: locked || checked === true, locked, offered };
};

/**
 * What the "..." menu of that row says under its on/off choice. A model that
 * cannot stop searching has no choice to offer, only this line.
 */
export const ModelBuiltinSearchNote = memo(() => {
  const { t } = useTranslation('chat');
  const { locked } = useModelBuiltinSearchRow();

  return (
    <Flexbox padding={8} style={{ minWidth: 100 }}>
      <div {...stylex.props(styles.description)}>
        {t(locked ? 'search.mode.useModelBuiltin.locked' : 'search.mode.useModelBuiltin.desc')}
      </div>
    </Flexbox>
  );
});

ModelBuiltinSearchNote.displayName = 'ModelBuiltinSearchNote';
