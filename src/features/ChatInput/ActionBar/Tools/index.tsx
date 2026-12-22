import { Blocks } from 'lucide-react';
import { memo, Suspense } from 'react';
import { useTranslation } from 'react-i18next';

import { useModelSupportToolUse } from '@/hooks/useModelSupportToolUse';
import { useAgentStore } from '@/store/agent';
import { agentByIdSelectors } from '@/store/agent/selectors';

import { useAgentId } from '../../hooks/useAgentId';
import { useEffectiveModel } from '../../hooks/useEffectiveModel';
import { ChatInputAction } from '../components/ChatInputAction';
import PopoverContent from './PopoverContent';
import { useControls } from './useControls';

const Tools = memo(() => {
  const { t } = useTranslation('setting');
  const { marketItems, marketHeader, autoCount, isPolicyMenuOpen } = useControls();

  const agentId = useAgentId();
  const { model, provider } = useEffectiveModel(agentId);
  const isManualMode = useAgentStore((s) =>
    agentId ? agentByIdSelectors.isManualModeById(agentId)(s) : false,
  );

  const enableFC = useModelSupportToolUse(model, provider);

  // A model without tool calls cannot use these tools. Manual mode (self-use
  // branch) keeps the panel open all the same: it holds the mode switch, the
  // tools stay as the agent's choice for a model that can call them, and the
  // search a model does on its own needs no tool calls at all.
  if (!enableFC && !isManualMode)
    return (
      <ChatInputAction
        disabled
        icon={Blocks}
        showTooltip={true}
        title={t('tools.picker.disabled')}
      />
    );

  return (
    <Suspense fallback={<ChatInputAction disabled icon={Blocks} title={t('tools.picker.title')} />}>
      <ChatInputAction
        icon={Blocks}
        showTooltip={false}
        title={t('tools.picker.title')}
        popover={{
          content: (
            <PopoverContent
              autoCount={autoCount}
              detailPopoverDisabled={isPolicyMenuOpen}
              header={marketHeader}
              items={marketItems}
              notice={enableFC ? undefined : t('tools.picker.disabled')}
            />
          ),
          maxWidth: 320,
          minWidth: 320,
          styles: {
            content: {
              padding: 0,
            },
          },
        }}
      />
    </Suspense>
  );
});

export default Tools;
