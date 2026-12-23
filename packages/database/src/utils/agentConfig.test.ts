import type { LobeAgentChatConfig } from '@lobechat/types';
import { describe, expect, it } from 'vitest';

import { getNewAgentChatConfig, getNewAgentPlugins } from './agentConfig';

const MANUAL = {
  enableAgentMode: false,
  memory: { enabled: false },
  searchMode: 'off',
  toolMode: 'chat',
};

describe('getNewAgentChatConfig', () => {
  it('stores manual mode, with the web browsing tool off, for an agent created blank', () => {
    expect(getNewAgentChatConfig({})).toEqual(MANUAL);
    expect(getNewAgentChatConfig({ model: 'gpt-5' })).toEqual(MANUAL);
    expect(getNewAgentChatConfig({ chatConfig: null })).toEqual(MANUAL);
  });

  it('keeps the rest of what the caller sent, including its own search choice', () => {
    expect(getNewAgentChatConfig({ chatConfig: { historyCount: 4, searchMode: 'auto' } })).toEqual({
      ...MANUAL,
      historyCount: 4,
      searchMode: 'auto',
    });
  });

  it('keeps explicit memory choices and defaults only the missing toggle', () => {
    expect(getNewAgentChatConfig({ chatConfig: { memory: { enabled: true } } })?.memory).toEqual({
      enabled: true,
    });
    expect(getNewAgentChatConfig({ chatConfig: { memory: { effort: 'low' } } })?.memory).toEqual({
      effort: 'low',
      enabled: false,
    });
  });

  it('leaves the mode to a caller that chose it', () => {
    const chosen: Partial<LobeAgentChatConfig>[] = [
      { enableAgentMode: true },
      { enableAgentMode: false },
      { toolMode: 'agent' },
      { enableAgentMode: false, searchMode: 'auto', toolMode: 'custom' },
    ];
    for (const chatConfig of chosen) {
      expect(getNewAgentChatConfig({ chatConfig })).toBe(chatConfig);
    }
  });

  it.each([
    { name: 'a hidden copy', source: { virtual: true } },
    { name: 'an agent from a market', source: { marketIdentifier: 'market-1' } },
    { name: 'a fork', source: { params: { forkedFromIdentifier: 'agent-1' } } },
    {
      name: 'an agent driven by an external CLI',
      source: { agencyConfig: { heterogeneousProvider: { type: 'claude' } } },
    },
    { name: 'an agent modelled on an external CLI', source: { model: 'claude-code' } },
  ])('writes nothing for $name', ({ source }) => {
    expect(getNewAgentChatConfig(source)).toBeUndefined();
    expect(getNewAgentChatConfig({ ...source, chatConfig: { historyCount: 2 } })).toEqual({
      historyCount: 2,
    });
  });

  it('leaves the Agent-mode plugin defaults out, as the stored agent is not in Agent mode', () => {
    const stored = { chatConfig: getNewAgentChatConfig({}), model: 'gpt-5' };

    expect(getNewAgentPlugins(stored)).toBeUndefined();
  });
});
