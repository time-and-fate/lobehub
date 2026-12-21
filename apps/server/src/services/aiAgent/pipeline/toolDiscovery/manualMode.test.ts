import type { LobeToolManifest } from '@lobechat/context-engine';
import { describe, expect, it } from 'vitest';

import { collectMcpIdentifiers, filterManualModePluginIds } from './manualMode';

const manifest = (identifier: string, type?: LobeToolManifest['type'], connector?: string) =>
  ({
    api: [{ description: '', name: 'run', parameters: {} }],
    ...(connector && { connector: { id: `row-${identifier}`, identifier: connector } }),
    identifier,
    meta: {},
    type,
  }) as LobeToolManifest;

describe('collectMcpIdentifiers', () => {
  it('collects MCP manifests by the connector they serve', () => {
    const identifiers = collectMcpIdentifiers([
      // A private row is keyed by its own tool prefix.
      manifest('github-abcd1234', 'mcp', 'github'),
      manifest('community-mcp', 'mcp'),
    ]);

    expect([...identifiers].sort()).toEqual(['community-mcp', 'github']);
  });

  it('ignores every other source and anything missing', () => {
    const identifiers = collectMcpIdentifiers([
      manifest('lobe-web-browsing', 'builtin'),
      manifest('lobehub-notion', 'builtin'),
      manifest('composio-gmail', 'standalone'),
      manifest('no-type'),
      undefined,
    ]);

    expect(identifiers.size).toBe(0);
  });
});

describe('filterManualModePluginIds', () => {
  const mcpIdentifiers = new Set(['github', 'community-mcp']);

  it('keeps the capability tools and the MCP connectors it knows a tool set for', () => {
    expect(
      filterManualModePluginIds(['lobe-attachments', 'github', 'community-mcp'], mcpIdentifiers),
    ).toEqual(['lobe-attachments', 'github', 'community-mcp']);
  });

  it('drops every other builtin tool, even when the agent lists it', () => {
    expect(
      filterManualModePluginIds(
        [
          'lobe-activator',
          'lobe-local-system',
          'lobe-remote-device',
          'builtin-skills',
          'lobe-task',
        ],
        mcpIdentifiers,
      ),
    ).toEqual([]);
  });

  it('drops an identifier outside the builtin registry when it is not known to be MCP', () => {
    expect(
      filterManualModePluginIds(
        ['lobehub-notion', 'composio-gmail', 'some-plugin', 'github'],
        mcpIdentifiers,
      ),
    ).toEqual(['github']);
  });
});
