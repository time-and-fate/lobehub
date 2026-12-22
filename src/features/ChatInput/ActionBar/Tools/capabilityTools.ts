import { MemoryManifest } from '@lobechat/builtin-tool-memory';
import { WebBrowsingManifest } from '@lobechat/builtin-tool-web-browsing';
import { type AgentPluginMode } from '@lobechat/types';

import { type LobeAgentChatConfig } from '@/types/agent';

/**
 * The row of the search a model does on its own (self-use branch). It is not a
 * tool of any list and nothing about it is written to `agents.plugins`, but it
 * has an id of its own so that it is switched, counted and listed like the two
 * capabilities below — as a row apart from the web browsing tool.
 */
export const ModelBuiltinSearchRowId = 'lobe-model-builtin-search';

/**
 * Memory and web browsing are runtime-managed builtin tools: the shared engine
 * rules (`resolveToolRules`) enable them from chatConfig — `memory.enabled` for
 * memory, `searchMode` for web browsing — instead of from `agents.plugins`. The
 * search a model does on its own is the same kind of switch (`useModelBuiltinSearch`).
 *
 * The Tools popover still gives them the same Pinned/Auto/Disable policy as every
 * other row, so the on/off half of that policy is translated into a chatConfig
 * patch here. Keeping a single source of truth for on/off means the row, the
 * memory injection and the search wiring can never disagree about whether the
 * capability is on. The optional pin is recorded in `agents.plugins` like every
 * other skill — chatConfig only carries on/off — so Pinned and Auto share a patch.
 */
const CAPABILITY_CONFIG_PATCHES: Record<
  string,
  { off: Partial<LobeAgentChatConfig>; on: Partial<LobeAgentChatConfig> }
> = {
  [ModelBuiltinSearchRowId]: {
    off: { useModelBuiltinSearch: false },
    on: { useModelBuiltinSearch: true },
  },
  [MemoryManifest.identifier]: {
    off: { memory: { enabled: false } },
    on: { memory: { enabled: true } },
  },
  [WebBrowsingManifest.identifier]: {
    off: { searchMode: 'off' },
    on: { searchMode: 'auto' },
  },
};

/** Whether `identifier`'s activation is backed by chatConfig rather than only `agents.plugins`. */
export const isCapabilityTool = (identifier: string): boolean =>
  identifier in CAPABILITY_CONFIG_PATCHES;

/**
 * chatConfig patch that applies `mode` to a capability tool, or `undefined` when the
 * identifier is not a capability tool (callers then fall back to the plugin policy).
 * Pinned and Auto both mean "on" — the difference is only where the explicit choice
 * is recorded — while Disabled means "off".
 */
export const resolveCapabilityConfigPatch = (
  identifier: string,
  mode: AgentPluginMode,
): Partial<LobeAgentChatConfig> | undefined => {
  const patches = CAPABILITY_CONFIG_PATCHES[identifier];
  if (!patches) return undefined;

  return mode === 'disabled' ? patches.off : patches.on;
};
