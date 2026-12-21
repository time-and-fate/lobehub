import { describe, expect, it } from 'vitest';

import type { ToolDispatchRefusedError } from './dispatchPolicy';
import { assertToolDispatchPolicy } from './dispatchPolicy';

const refusal = (run: () => void): ToolDispatchRefusedError => {
  try {
    run();
  } catch (error) {
    return error as ToolDispatchRefusedError;
  }
  throw new Error('expected the dispatch to be refused');
};

type DispatchInput = Parameters<typeof assertToolDispatchPolicy>[0];

const manualCall = (overrides: Partial<DispatchInput> = {}): DispatchInput => ({
  apiName: 'lookup',
  chatConfig: { enableAgentMode: false, toolMode: 'chat' },
  identifier: 'my-mcp',
  plugins: [],
  ...overrides,
});

describe('manual mode dispatch', () => {
  it('refuses a tool that is neither on the agent’s list nor granted by the run', () => {
    expect(refusal(() => assertToolDispatchPolicy(manualCall())).reason).toBe('custom_tool_set');
  });

  it('applies the same rule inside an Agent-mode conversation', () => {
    expect(
      refusal(() => assertToolDispatchPolicy(manualCall({ conversationMode: 'agent' }))).reason,
    ).toBe('custom_tool_set');
  });

  it('dispatches an MCP connector the agent turned on', () => {
    expect(() =>
      assertToolDispatchPolicy(manualCall({ plugins: [{ identifier: 'my-mcp', mode: 'auto' }] })),
    ).not.toThrow();
  });

  it('dispatches a capability tool the run itself granted', () => {
    expect(() =>
      assertToolDispatchPolicy(
        manualCall({
          apiName: 'search',
          grantedToolIds: ['lobe-web-browsing'],
          identifier: 'lobe-web-browsing',
        }),
      ),
    ).not.toThrow();
  });

  it('refuses a connector the user turned off after the run started', () => {
    expect(
      refusal(() =>
        assertToolDispatchPolicy(
          manualCall({ plugins: [{ identifier: 'my-mcp', mode: 'disabled' }] }),
        ),
      ).reason,
    ).toBe('tool_disabled');
  });

  it('keeps the rule of a focused builtin toolset as it was', () => {
    // A `custom` toolset still follows the conversation switch for its prompt
    // flag, and still refuses anything outside its declared plugins.
    expect(
      refusal(() =>
        assertToolDispatchPolicy(
          manualCall({
            chatConfig: { enableAgentMode: false, toolMode: 'custom' },
            conversationMode: 'agent',
          }),
        ),
      ).reason,
    ).toBe('custom_tool_set');
  });
});
