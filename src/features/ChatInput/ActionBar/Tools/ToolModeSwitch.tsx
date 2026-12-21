import { type AgentToolMode, agentToolModeMarkers, resolveToolMode } from '@lobechat/types';
import { Flexbox, Segmented } from '@lobehub/ui';
import { cssVar } from '@lobehub/ui/stylex/cssVar.stylex';
import * as stylex from '@stylexjs/stylex';
import { memo } from 'react';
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
 * Switches the agent between manual and Agent mode (self-use branch). It sits
 * at the top of the Tools popover, the place that lists what each mode offers.
 *
 * A focused builtin toolset (`toolMode: 'custom'`) and an external CLI agent
 * have no mode to switch, so the row is not rendered for them.
 */
export const ToolModeSwitch = memo(() => {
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

  if (!canSwitch) return null;

  return (
    <Flexbox gap={4} paddingBlock={6} paddingInline={8}>
      <Flexbox horizontal align={'center'} gap={8} justify={'space-between'}>
        <span {...stylex.props(styles.title)}>{t('tools.mode.title')}</span>
        <Segmented
          disabled={!canEdit}
          size={'small'}
          value={isManualMode ? 'manual' : 'agent'}
          options={[
            { label: t('tools.mode.manual'), value: 'manual' },
            { label: t('tools.mode.agent'), value: 'agent' },
          ]}
          onChange={(mode) => updateAgentChatConfig(agentToolModeMarkers(mode as AgentToolMode))}
        />
      </Flexbox>
      <div {...stylex.props(styles.description)}>
        {isManualMode ? t('tools.mode.manualDesc') : t('tools.mode.agentDesc')}
      </div>
    </Flexbox>
  );
});

ToolModeSwitch.displayName = 'ToolModeSwitch';
