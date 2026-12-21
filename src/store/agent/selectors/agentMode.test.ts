import { describe, expect, it } from 'vitest';

import { isOutOfAgentModeConfig } from './agentMode';

describe('isOutOfAgentModeConfig', () => {
  it('is out of Agent mode for either stored form of the manual markers', () => {
    expect(isOutOfAgentModeConfig({ enableAgentMode: false, toolMode: 'chat' })).toBe(true);
    // An older row that only carries the flag.
    expect(isOutOfAgentModeConfig({ enableAgentMode: false })).toBe(true);
  });

  it('is out of Agent mode for a focused builtin system agent', () => {
    expect(isOutOfAgentModeConfig({ enableAgentMode: false, toolMode: 'custom' })).toBe(true);
  });

  it('stays in Agent mode in every other case', () => {
    expect(isOutOfAgentModeConfig(undefined)).toBe(false);
    expect(isOutOfAgentModeConfig({})).toBe(false);
    expect(isOutOfAgentModeConfig({ enableAgentMode: true, toolMode: 'agent' })).toBe(false);
    expect(isOutOfAgentModeConfig({ toolMode: 'agent' })).toBe(false);
    // The stored flag yields to an explicit Agent mode.
    expect(isOutOfAgentModeConfig({ enableAgentMode: false, toolMode: 'agent' })).toBe(false);
    // A custom toolset that did not opt out runs as an agent.
    expect(isOutOfAgentModeConfig({ toolMode: 'custom' })).toBe(false);
    expect(isOutOfAgentModeConfig({ enableAgentMode: true, toolMode: 'custom' })).toBe(false);
  });
});
