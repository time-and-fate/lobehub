import { DEFAULT_AGENT_CONFIG, isHeterogeneousAgentModelId } from '@lobechat/const';
import {
  type AgentPluginEntry,
  agentToolModeMarkers,
  type LobeAgentChatConfig,
  type LobeAgentConfig,
  resolveToolMode,
} from '@lobechat/types';
import { cleanObject, merge } from '@lobechat/utils';
import { isRecord } from '@lobechat/utils/object';
import type { PartialDeep } from 'type-fest';

import type { NewAgent } from '../schemas';

/** Seed the picker's on-demand choices once, when creating an ordinary agent. */
export const getNewAgentPlugins = (
  config: Pick<
    NewAgent,
    'agencyConfig' | 'chatConfig' | 'marketIdentifier' | 'params' | 'plugins' | 'virtual'
  >,
): AgentPluginEntry[] | null | undefined => {
  if (
    config.plugins !== undefined ||
    config.virtual ||
    config.marketIdentifier ||
    (isRecord(config.params) && config.params.forkedFromIdentifier) ||
    config.agencyConfig?.heterogeneousProvider ||
    resolveToolMode(config.chatConfig) !== 'agent'
  )
    return config.plugins;

  return [
    { identifier: 'lobe-image-generation', mode: 'auto' },
    { identifier: 'lobe-video-generation', mode: 'auto' },
    { identifier: 'lobe-agent-documents', mode: 'auto' },
    { identifier: 'lobe-agent', mode: 'auto' },
  ];
};

interface NewAgentModeSource {
  agencyConfig?: { heterogeneousProvider?: unknown } | null;
  chatConfig?: Partial<LobeAgentChatConfig> | null;
  marketIdentifier?: string | null;
  model?: unknown;
  params?: unknown;
  virtual?: boolean | null;
}

/**
 * The chat config an agent a user creates blank is stored with, on this branch
 * (self-use): manual mode, with the web browsing tool off, so nothing reaches
 * the model before the user turns it on. It is written once, at creation, so a
 * later change of this default never moves the agents that already exist.
 *
 * The agents {@link getNewAgentPlugins} leaves alone keep what their caller
 * sent — one installed from a market, copied, or virtual — and so does one
 * driven by an external CLI, whose runtime has no use for a tool mode, and a
 * caller that chose the mode itself.
 */
export const getNewAgentChatConfig = (
  config: NewAgentModeSource,
): LobeAgentChatConfig | null | undefined => {
  const { chatConfig } = config;
  if (
    config.virtual ||
    config.marketIdentifier ||
    (isRecord(config.params) && config.params.forkedFromIdentifier) ||
    config.agencyConfig?.heterogeneousProvider ||
    (typeof config.model === 'string' && isHeterogeneousAgentModelId(config.model)) ||
    chatConfig?.toolMode !== undefined ||
    chatConfig?.enableAgentMode !== undefined
  )
    return chatConfig;

  return {
    ...agentToolModeMarkers('manual'),
    ...chatConfig,
    // The web browsing tool waits to be turned on, like every other tool.
    searchMode: chatConfig?.searchMode ?? 'off',
  };
};

/** Shared by AgentService and execution snapshots: system → server → account → personal → Agent. */
export const mergeAgentDefaultConfig = (
  agent: Record<string, unknown>,
  options: {
    /** Account-level defaults (personal scope only), applied below the user's own defaults. */
    accountDefault?: PartialDeep<LobeAgentConfig>;
    serverDefault?: PartialDeep<LobeAgentConfig>;
    userDefault?: unknown;
    workspaceId?: string | null;
  },
): LobeAgentConfig => {
  const base = merge(DEFAULT_AGENT_CONFIG, options.serverDefault ?? {});
  // Shared Agents must never inherit the requesting member's personal or account defaults.
  if (options.workspaceId) return merge(base, cleanObject(agent));

  const userConfig =
    (options.userDefault as { config?: PartialDeep<LobeAgentConfig> } | undefined)?.config ?? {};
  return merge(merge(merge(base, options.accountDefault ?? {}), userConfig), cleanObject(agent));
};
