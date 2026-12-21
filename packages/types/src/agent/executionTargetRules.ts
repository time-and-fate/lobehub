import { BRANDING_NAME } from '@lobechat/business-const';

import type { ConversationMode } from '../topic';
import type { DeviceExecutionTarget, ExecutionPlan } from './agencyConfig';
import type { RuntimeEnvMode } from './agentConfig';
import type { LobeAgentChatConfig } from './chatConfig';

/**
 * Tool-resolution mode: an explicit `toolMode` wins; otherwise it derives from
 * `enableAgentMode` (undefined = agent).
 *
 * - `'agent'` — the full agent toolset, with the activator for on-demand tools.
 * - `'chat'` — manual mode (self-use branch): exactly the tools the user turned on.
 * - `'custom'` — the toolset is exactly the agent's declared plugins, for
 *   focused builtin system agents.
 *
 * Every host derives the mode through this function so the tool engine, the
 * context engine and the execution plan agree on it.
 */
export const resolveToolMode = (
  chatConfig: Pick<LobeAgentChatConfig, 'enableAgentMode' | 'toolMode'> | undefined | null,
): 'agent' | 'chat' | 'custom' =>
  chatConfig?.toolMode ?? (chatConfig?.enableAgentMode === false ? 'chat' : 'agent');

type ChatConfigModeMarkers = Pick<LobeAgentChatConfig, 'enableAgentMode' | 'toolMode'>;

/**
 * Manual mode (self-use branch): the agent runs exactly the tools its user
 * turned on, with none of the agent-mode prompt sections. It is stored the way
 * the retired user-facing Chat mode was — `toolMode: 'chat'`, or the older bare
 * `enableAgentMode: false` — so rows saved before the upgrade keep working.
 * Focused builtin system agents use `toolMode: 'custom'` instead and are never
 * manual.
 */
export const isManualModeConfig = (chatConfig: ChatConfigModeMarkers | undefined | null): boolean =>
  resolveToolMode(chatConfig) === 'chat';

/** A manual config in its canonical form: both markers written explicitly. */
export const toManualModeConfig = <T extends ChatConfigModeMarkers>(config: T): T => ({
  ...config,
  enableAgentMode: false,
  toolMode: 'chat',
});

/**
 * Writes a manual config in its canonical form and leaves every other config
 * as it is. Upstream used the same function to upgrade the retired Chat mode
 * to Agent mode at read time; on this branch the markers mean manual mode.
 */
export const normalizeAgentChatConfigMode = <T extends ChatConfigModeMarkers>(config: T): T => {
  if (!config || !isManualModeConfig(config)) return config;
  return toManualModeConfig(config);
};

/**
 * Applies the conversation's mode switch to a stored config. A `custom`
 * toolset stays custom; the switch only decides whether its prompt carries the
 * agent-mode sections.
 *
 * Every other config follows the switch, with one exception on this branch:
 * manual mode is the agent's own setting and is never upgraded to Agent mode.
 */
export const withConversationMode = (
  config: LobeAgentChatConfig,
  mode?: ConversationMode,
): LobeAgentChatConfig => {
  if (config?.toolMode === 'custom') {
    return mode === 'agent' ? { ...config, enableAgentMode: true } : config;
  }
  const normalized = normalizeAgentChatConfigMode(config);
  if (!mode || isManualModeConfig(normalized)) return normalized;
  return { ...normalized, enableAgentMode: true, toolMode: 'agent' };
};

/** The two modes a user switches their agent between. */
export type AgentToolMode = 'agent' | 'manual';

/**
 * The mode markers to write for `mode`. They are a chatConfig patch: whatever
 * else the config holds — search, memory, its tool list — stays as it is.
 */
export const agentToolModeMarkers = (mode: AgentToolMode): ChatConfigModeMarkers =>
  mode === 'manual'
    ? { enableAgentMode: false, toolMode: 'chat' }
    : { enableAgentMode: true, toolMode: 'agent' };

/**
 * The write access of the memory tool. An unset `memory.toolPermission` means
 * read-only in manual mode (self-use branch) and read-write in every other mode.
 */
export const resolveMemoryToolPermission = (
  chatConfig:
    Pick<LobeAgentChatConfig, 'enableAgentMode' | 'memory' | 'toolMode'> | undefined | null,
): 'read-only' | 'read-write' =>
  chatConfig?.memory?.toolPermission ??
  (isManualModeConfig(chatConfig) ? 'read-only' : 'read-write');

/** The runtime-mode tool gate (`cloud` / `local` / `none`) of an execution target. */
export const executionTargetToRuntimeMode = (target: DeviceExecutionTarget): RuntimeEnvMode => {
  switch (target) {
    case 'local': {
      return 'local';
    }
    case 'sandbox': {
      return 'cloud';
    }
    default: {
      return 'none';
    }
  }
};

export const isDeviceCapablePlan = (plan: ExecutionPlan): boolean =>
  plan.kind === 'device' || plan.kind === 'device-unrouted' || plan.kind === 'device-wakeable';

/**
 * The run is committed to ONE device: either already routed (`device`, which
 * includes the opt-in `auto` single-online activation), bound to a managed
 * cloud device that is starting (`device-wakeable`), or locked to an explicit
 * binding that is currently offline (`bound-device-offline` waits for that
 * machine rather than hopping elsewhere). A locked run has no device
 * decision left, so the remote-device picker must not exist for it — not even
 * as an activator-discoverable manifest, since explicit activation bypasses
 * the rule-layer gates.
 */
export const isDeviceLockedPlan = (plan: ExecutionPlan): boolean =>
  plan.kind === 'device' ||
  plan.kind === 'device-wakeable' ||
  (plan.kind === 'device-unrouted' && plan.reason === 'bound-device-offline');

/**
 * What the model is told when it reaches for the remote-device picker on a
 * locked run. The picker is walled off (see {@link isDeviceLockedPlan}), so
 * without this it only looks missing ("Not found", "no available tool") and
 * the model keeps retrying, or gives up without telling the user that switching
 * devices is theirs to do.
 */
export const describeLockedDevicePicker = (plan: ExecutionPlan): string | undefined => {
  if (!isDeviceLockedPlan(plan)) return;

  const switchHint =
    'You cannot activate another device from here. If the user wants a different device, tell them to pick it in the device selector of the chat input and send the message again.';

  switch (plan.kind) {
    case 'device': {
      return `Device switching is off for this run: it is locked to device "${plan.deviceId}", where the Local System tools already run. ${switchHint}`;
    }
    case 'device-wakeable': {
      return `Device switching is off for this run: it is locked to the managed cloud device "${plan.deviceId}", which is starting. Its tools answer DEVICE_WAKING until it is online; wait and retry them. ${switchHint}`;
    }
    default: {
      return `Device switching is off for this run: it is locked to the user's bound device, which is offline. Tell the user to reconnect it (${BRANDING_NAME} desktop app or \`lh connect\`). ${switchHint}`;
    }
  }
};
