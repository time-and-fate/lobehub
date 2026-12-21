import { isBuiltinToolIdentifier } from '@lobechat/builtin-tools';
import type { LobeToolManifest } from '@lobechat/context-engine';
import { isManualModeListIdentifier } from '@lobechat/mecha';
import { manifestBaseIdentifier } from '@lobechat/types';

/**
 * The base identifiers this run holds an MCP tool set for: connector rows
 * (a user-defined MCP, a marketplace connection with an endpoint) and
 * installed plugins served over MCP. A connector row's manifest is keyed by the
 * row's tool prefix, so the connector it serves is what gets collected.
 */
export const collectMcpIdentifiers = (
  manifests: readonly (LobeToolManifest | undefined)[],
): ReadonlySet<string> =>
  new Set(
    manifests.flatMap((manifest) =>
      manifest?.type === 'mcp' ? [manifestBaseIdentifier(manifest)] : [],
    ),
  );

/**
 * The part of a manual-mode run's candidate list that may reach the model:
 * the capability builtin tools, and MCP. Everything else the list picked up —
 * another builtin tool, a skill, a Composio toolkit, an installed plugin that
 * is not MCP, an `@`-mention, a turn-scoped injection such as the task or
 * message tool — is dropped here.
 *
 * The capability tools keep their runtime gates in the shared rules
 * (`resolveManualModeRules`); an MCP connector on the list is invoked as it is,
 * the way an exact toolset invokes its connectors.
 */
export const filterManualModePluginIds = (
  pluginIds: readonly string[],
  mcpIdentifiers: ReadonlySet<string>,
): string[] =>
  pluginIds.filter(
    (identifier) =>
      isManualModeListIdentifier(identifier) &&
      (isBuiltinToolIdentifier(identifier) || mcpIdentifiers.has(identifier)),
  );
