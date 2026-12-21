import { describe, expect, it } from 'vitest';

import { collectManualModeToolIds, MANUAL_MODE_BUILTIN_TOOL_IDS } from './manualMode';

describe('collectManualModeToolIds', () => {
  it('lists the two generation tools', () => {
    expect([...MANUAL_MODE_BUILTIN_TOOL_IDS].sort()).toEqual([
      'lobe-image-generation',
      'lobe-video-generation',
    ]);
  });

  it('adds every MCP connector and the plugins served over MCP', () => {
    const ids = collectManualModeToolIds({
      connectors: [{ identifier: 'github' }, { identifier: 'free' }],
      plugins: [
        { identifier: 'community-mcp', runtimeType: 'mcp' },
        { identifier: 'legacy-mcp', runtimeType: 'mcp' },
      ],
    });

    expect([...ids].sort()).toEqual([
      'community-mcp',
      'free',
      'github',
      'legacy-mcp',
      'lobe-image-generation',
      'lobe-video-generation',
    ]);
  });

  it('leaves out a plugin that is not served over MCP', () => {
    const ids = collectManualModeToolIds({
      connectors: [],
      plugins: [
        { identifier: 'cli-plugin', runtimeType: 'cli' },
        { identifier: 'no-runtime-type' },
        { identifier: 'empty-runtime-type', runtimeType: null },
      ],
    });

    expect([...ids]).not.toContain('cli-plugin');
    expect([...ids]).not.toContain('no-runtime-type');
    expect([...ids]).not.toContain('empty-runtime-type');
  });
});
