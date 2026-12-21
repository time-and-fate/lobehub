import { describe, expect, it } from 'vitest';

import type { LobeAgentChatConfig } from './chatConfig';
import {
  agentToolModeMarkers,
  isManualModeConfig,
  normalizeAgentChatConfigMode,
  resolveMemoryToolPermission,
  resolveToolMode,
  toManualModeConfig,
  withConversationMode,
} from './executionTargetRules';

describe('manual mode markers', () => {
  it('reads the stored Chat-mode marker as manual mode', () => {
    expect(resolveToolMode({ enableAgentMode: false, toolMode: 'chat' })).toBe('chat');
    expect(resolveToolMode({ toolMode: 'chat' })).toBe('chat');
    // Rows older than `toolMode` only carry the flag.
    expect(resolveToolMode({ enableAgentMode: false })).toBe('chat');
  });

  it('keeps Agent and Custom modes apart from manual mode', () => {
    expect(resolveToolMode(undefined)).toBe('agent');
    expect(resolveToolMode({})).toBe('agent');
    expect(resolveToolMode({ toolMode: 'agent' })).toBe('agent');
    expect(resolveToolMode({ enableAgentMode: true })).toBe('agent');
    // An explicit toolMode wins over the flag, as it did when Chat mode existed.
    expect(resolveToolMode({ enableAgentMode: false, toolMode: 'agent' })).toBe('agent');
    // The combination the focused builtin system agents use.
    expect(resolveToolMode({ enableAgentMode: false, toolMode: 'custom' })).toBe('custom');
    expect(resolveToolMode({ toolMode: 'custom' })).toBe('custom');
  });

  it('recognizes a manual config and nothing else', () => {
    expect(isManualModeConfig({ enableAgentMode: false, toolMode: 'chat' })).toBe(true);
    expect(isManualModeConfig({ enableAgentMode: false })).toBe(true);
    expect(isManualModeConfig({ toolMode: 'custom', enableAgentMode: false })).toBe(false);
    expect(isManualModeConfig({ toolMode: 'agent' })).toBe(false);
    expect(isManualModeConfig({})).toBe(false);
    expect(isManualModeConfig(undefined)).toBe(false);
    expect(isManualModeConfig(null)).toBe(false);
  });

  it('writes both markers of a manual config and keeps the rest', () => {
    const stored: LobeAgentChatConfig = { enableAgentMode: false, searchMode: 'off' };

    expect(toManualModeConfig(stored)).toEqual({
      enableAgentMode: false,
      searchMode: 'off',
      toolMode: 'chat',
    });
  });
});

describe('normalizeAgentChatConfigMode', () => {
  it('completes an older manual row without changing what it stored', () => {
    const stored = { enableAgentMode: false, searchMode: 'off' as const };

    expect(normalizeAgentChatConfigMode(stored)).toEqual({
      enableAgentMode: false,
      searchMode: 'off',
      toolMode: 'chat',
    });
    // The stored row itself is never rewritten.
    expect(stored).toEqual({ enableAgentMode: false, searchMode: 'off' });
  });

  it('returns an already complete manual config unchanged in value', () => {
    const stored = { enableAgentMode: false, toolMode: 'chat' as const };

    expect(normalizeAgentChatConfigMode(stored)).toEqual(stored);
  });

  it('leaves Agent and Custom configs as they are', () => {
    const agent = { enableAgentMode: true, toolMode: 'agent' as const };
    const builtin = { enableAgentMode: false, toolMode: 'custom' as const };

    expect(normalizeAgentChatConfigMode(agent)).toBe(agent);
    expect(normalizeAgentChatConfigMode(builtin)).toBe(builtin);
    const plain: LobeAgentChatConfig = { searchMode: 'off' };
    expect(normalizeAgentChatConfigMode(plain)).toBe(plain);
  });
});

describe('withConversationMode', () => {
  it('does not upgrade a manual agent to Agent mode in an Agent-mode conversation', () => {
    const config = withConversationMode(
      { enableAgentMode: false, searchMode: 'off', toolMode: 'chat' },
      'agent',
    );

    expect(config).toEqual({ enableAgentMode: false, searchMode: 'off', toolMode: 'chat' });
  });

  it('does the same for an older row that only carries the flag', () => {
    expect(withConversationMode({ enableAgentMode: false }, 'agent')).toEqual({
      enableAgentMode: false,
      toolMode: 'chat',
    });
    expect(withConversationMode({ enableAgentMode: false })).toEqual({
      enableAgentMode: false,
      toolMode: 'chat',
    });
  });

  it('still upgrades an ordinary config to Agent mode', () => {
    expect(withConversationMode({ searchMode: 'off' }, 'agent')).toEqual({
      enableAgentMode: true,
      searchMode: 'off',
      toolMode: 'agent',
    });
    expect(withConversationMode({ searchMode: 'off' })).toEqual({ searchMode: 'off' });
  });

  it('keeps the upstream rule for a custom toolset, builtin agents included', () => {
    const builtin = {
      enableAgentMode: false,
      searchMode: 'off' as const,
      toolMode: 'custom' as const,
    };

    expect(withConversationMode(builtin, 'agent')).toEqual({
      enableAgentMode: true,
      searchMode: 'off',
      toolMode: 'custom',
    });
    expect(withConversationMode(builtin)).toBe(builtin);
  });
});

describe('agentToolModeMarkers', () => {
  const stored: LobeAgentChatConfig = {
    enableAgentMode: true,
    memory: { enabled: true },
    searchMode: 'auto',
    toolMode: 'agent',
  };

  it('is a patch that switches an agent to manual mode and keeps the rest', () => {
    expect({ ...stored, ...agentToolModeMarkers('manual') }).toEqual({
      enableAgentMode: false,
      memory: { enabled: true },
      searchMode: 'auto',
      toolMode: 'chat',
    });
  });

  it('switches a manual agent back to Agent mode', () => {
    expect(agentToolModeMarkers('agent')).toEqual({ enableAgentMode: true, toolMode: 'agent' });
  });

  it('writes markers that resolve to the mode asked for', () => {
    expect(resolveToolMode(agentToolModeMarkers('manual'))).toBe('chat');
    expect(resolveToolMode(agentToolModeMarkers('agent'))).toBe('agent');
  });
});

describe('resolveMemoryToolPermission', () => {
  it('defaults to read-only in manual mode, for either stored form', () => {
    for (const chatConfig of [
      { enableAgentMode: false, toolMode: 'chat' as const },
      { enableAgentMode: false },
    ]) {
      expect(resolveMemoryToolPermission(chatConfig)).toBe('read-only');
      expect(resolveMemoryToolPermission({ ...chatConfig, memory: { enabled: true } })).toBe(
        'read-only',
      );
    }
  });

  it('defaults to read-write in every other mode', () => {
    expect(resolveMemoryToolPermission({})).toBe('read-write');
    expect(resolveMemoryToolPermission({ toolMode: 'agent' })).toBe('read-write');
    expect(resolveMemoryToolPermission({ toolMode: 'custom' })).toBe('read-write');
    expect(resolveMemoryToolPermission(undefined)).toBe('read-write');
  });

  it('honours the permission the config states', () => {
    const manual = { enableAgentMode: false, toolMode: 'chat' as const };

    expect(
      resolveMemoryToolPermission({ ...manual, memory: { toolPermission: 'read-write' } }),
    ).toBe('read-write');
    expect(resolveMemoryToolPermission({ memory: { toolPermission: 'read-only' } })).toBe(
      'read-only',
    );
  });
});
