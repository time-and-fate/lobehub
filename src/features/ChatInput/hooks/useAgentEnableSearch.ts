'use client';

import { useAgentStore } from '@/store/agent';
import { chatConfigByIdSelectors } from '@/store/agent/selectors';

import { useAgentId } from './useAgentId';

/**
 * Hook to check whether the web browsing tool is on for the current agent
 * context. The tool is its own switch (self-use branch): a model that searches
 * on its own does not turn the tool on with it, so this reads that switch alone
 * — the action that uses it toggles exactly this.
 * Uses agentId from ChatInput store if provided, otherwise falls back to activeAgentId.
 */
export const useAgentEnableSearch = () => {
  const agentId = useAgentId();

  return useAgentStore((s) => chatConfigByIdSelectors.getSearchModeById(agentId)(s) !== 'off');
};
