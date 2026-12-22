import { type AgentToolMode, agentToolModeMarkers, resolveToolMode } from '@lobechat/types';
import { Flexbox, Segmented } from '@lobehub/ui';
import { cssVar } from '@lobehub/ui/stylex/cssVar.stylex';
import * as stylex from '@stylexjs/stylex';
import { memo, useCallback } from 'react';
import { useTranslation } from 'react-i18next';

import { usePermission } from '@/hooks/usePermission';
import { useAgentStore } from '@/store/agent';
import { agentByIdSelectors } from '@/store/agent/selectors';
import { densityTokens } from '@/styles/density.stylex';

import { useAgentId } from '../../hooks/useAgentId';
import { useUpdateAgentConfig } from '../../hooks/useUpdateAgentConfig';

const styles = stylex.create({
  description: { fontSize: 12, lineHeight: '18px', color: cssVar.colorTextDescription },
  title: { fontSize: densityTokens['--lobe-density-font-size'], fontWeight: 500 },
});

/**
 * The mode of the agent being edited (self-use branch): manual or Agent, the
 * labels of the switch, and the write that changes it.
 *
 * A focused builtin toolset (`toolMode: 'custom'`) and an external CLI agent
 * have no mode to switch: `canSwitch` is false and nothing should be rendered.
 */
export const useToolModeSwitch = () => {
  const { t } = useTranslation('setting');
  const agentId = useAgentId();
  const isManualMode = useAgentStore((s) =>
    agentId ? agentByIdSelectors.isManualModeById(agentId)(s) : false,
  );
  const canSwitch = useAgentStore(
    (s) =>
      !!agentId &&
      resolveToolMode(agentByIdSelectors.getAgentConfigById(agentId)(s)?.chatConfig) !== 'custom' &&
      !agentByIdSelectors.isAgentHeterogeneousById(agentId)(s),
  );
  const { allowed: canEdit } = usePermission('edit_own_content');
  const { updateAgentChatConfig } = useUpdateAgentConfig();

  const setMode = useCallback(
    (mode: AgentToolMode) => updateAgentChatConfig(agentToolModeMarkers(mode)),
    [updateAgentChatConfig],
  );

  return {
    canSwitch,
    description: isManualMode ? t('tools.mode.manualDesc') : t('tools.mode.agentDesc'),
    disabled: !canEdit,
    isManualMode,
    options: [
      { label: t('tools.mode.manual'), value: 'manual' },
      { label: t('tools.mode.agent'), value: 'agent' },
    ],
    setMode,
    title: t('tools.mode.title'),
  };
};

/**
 * The mode switch as a block of its own — a title, the switch and a line on
 * what the current mode means. It sits wherever an agent's tools are listed:
 * the Tools popover, the Tools tab of the working sidebar, the Tools settings
 * page. The advanced params panel shows the same switch as one of its rows.
 */
export const ToolModeSwitch = memo(() => {
  const { canSwitch, description, disabled, isManualMode, options, setMode, title } =
    useToolModeSwitch();

  if (!canSwitch) return null;

  return (
    <Flexbox gap={4} paddingBlock={6} paddingInline={8}>
      <Flexbox horizontal align={'center'} gap={8} justify={'space-between'}>
        <span {...stylex.props(styles.title)}>{title}</span>
        <Segmented
          disabled={disabled}
          options={options}
          size={'small'}
          value={isManualMode ? 'manual' : 'agent'}
          onChange={(mode) => setMode(mode as AgentToolMode)}
        />
      </Flexbox>
      <div {...stylex.props(styles.description)}>{description}</div>
    </Flexbox>
  );
});

ToolModeSwitch.displayName = 'ToolModeSwitch';
