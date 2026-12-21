import { describe, expect, it } from 'vitest';

import { resolveToolRules } from './resolveToolRules';
import type { ToolRuleRequest } from './types';

/** A manual-mode run: no execution environment, every fact closed unless the test opens it. */
const manualRequest = (overrides: Partial<ToolRuleRequest> = {}): ToolRuleRequest => ({
  agent: {
    chatConfig: { enableAgentMode: false, searchMode: 'off', toolMode: 'chat' },
    plugins: [],
  },
  executionTarget: 'none',
  localExecutionReady: false,
  model: { canUseFC: true },
  ...overrides,
});

describe('resolveToolRules in manual mode', () => {
  it('reads either stored marker as manual mode', () => {
    expect(manualRequest().agent.chatConfig?.toolMode).toBe('chat');
    expect(
      resolveToolRules(
        manualRequest({ agent: { chatConfig: { enableAgentMode: false }, plugins: [] } }),
      ).toolMode,
    ).toBe('chat');
    expect(resolveToolRules(manualRequest()).toolMode).toBe('chat');
  });

  it('never opens the activator and adds no agent-mode default', () => {
    const resolved = resolveToolRules(manualRequest());

    expect(resolved.allowExplicitActivation).toBe(false);
    expect(resolved.defaultToolIds).toEqual([
      'lobe-attachments',
      'lobe-knowledge-base',
      'lobe-user-memory',
      'lobe-web-browsing',
      'lobe-image-generation',
      'lobe-video-generation',
    ]);
    expect(resolved.runtimeMode).toBe('none');
  });

  it('offers no builtin tool beyond the capability tools, even when the agent lists it', () => {
    const { rules } = resolveToolRules(
      manualRequest({
        agent: {
          chatConfig: { enableAgentMode: false, searchMode: 'off', toolMode: 'chat' },
          plugins: [
            'my-mcp',
            'lobe-activator',
            'lobe-browser',
            'lobe-cloud-sandbox',
            'lobe-local-system',
            'lobe-remote-device',
            'builtin-skills',
          ],
        },
        runtimePluginIds: ['runtime-plugin'],
      }),
    );

    expect(rules).toEqual({
      'my-mcp': true,
      'lobe-attachments': false,
      'lobe-knowledge-base': false,
      'lobe-user-memory': false,
      'lobe-web-browsing': false,
    });
  });

  it('enables a capability tool when its condition is met, with or without a list entry', () => {
    const open = resolveToolRules(
      manualRequest({
        agent: {
          chatConfig: { enableAgentMode: false, searchMode: 'auto', toolMode: 'chat' },
          plugins: ['lobe-attachments'],
        },
        hasEnabledKnowledgeBases: true,
        hasOversizedFiles: true,
        memoryEnabled: true,
      }),
    ).rules;

    expect(open['lobe-attachments']).toBe(true);
    expect(open['lobe-knowledge-base']).toBe(true);
    expect(open['lobe-user-memory']).toBe(true);
    expect(open['lobe-web-browsing']).toBe(true);

    // Search off: the entry a saved config may still carry does not turn the tool on.
    const searchOff = resolveToolRules(
      manualRequest({
        agent: {
          chatConfig: { enableAgentMode: false, searchMode: 'off', toolMode: 'chat' },
          plugins: ['lobe-web-browsing'],
        },
      }),
    ).rules;
    expect(searchOff['lobe-web-browsing']).toBe(false);
  });

  it('follows the host search decision for the web-browsing tool', () => {
    const agent = {
      chatConfig: { enableAgentMode: false, searchMode: 'off' as const, toolMode: 'chat' as const },
      plugins: [],
    };

    expect(resolveToolRules(manualRequest({ agent })).rules['lobe-web-browsing']).toBe(false);
    expect(
      resolveToolRules(manualRequest({ agent, useApplicationBuiltinSearchTool: true })).rules[
        'lobe-web-browsing'
      ],
    ).toBe(true);
  });

  it('keeps the stored agent settings a disabled entry or a wall names out of the run', () => {
    const resolved = resolveToolRules(
      manualRequest({
        agent: {
          chatConfig: { enableAgentMode: false, searchMode: 'auto', toolMode: 'chat' },
          plugins: ['my-mcp'],
        },
        disabledPluginIds: ['my-mcp', 'lobe-web-browsing'],
        memoryEnabled: true,
      }),
    );

    expect(resolved.excludedIdentifiers.has('my-mcp')).toBe(true);
    expect(resolved.excludedIdentifiers.has('lobe-web-browsing')).toBe(true);
    // The wall is the authority; the rule still reads on.
    expect(resolved.rules['lobe-web-browsing']).toBe(true);
  });

  it('leaves the exact toolset of a focused builtin agent untouched', () => {
    const custom = resolveToolRules(
      manualRequest({
        agent: { chatConfig: { enableAgentMode: false, toolMode: 'custom' }, plugins: ['a', 'b'] },
      }),
    );

    expect(custom.toolMode).toBe('custom');
    expect(custom.rules).toEqual({ a: true, b: true });
    expect(custom.defaultToolIds).toEqual(['a', 'b']);
  });
});
