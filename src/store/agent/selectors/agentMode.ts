import { isManualModeConfig, type LobeAgentChatConfig } from '@lobechat/types';

/**
 * Whether a stored config takes its agent out of Agent mode: manual mode
 * (self-use branch), stored as `toolMode: 'chat'` or as the older bare
 * `enableAgentMode: false`; or a focused builtin system agent that declares
 * `toolMode: 'custom'` with `enableAgentMode: false`.
 */
export const isOutOfAgentModeConfig = (chatConfig: LobeAgentChatConfig | undefined): boolean =>
  isManualModeConfig(chatConfig) ||
  (chatConfig?.toolMode === 'custom' && chatConfig.enableAgentMode === false);
