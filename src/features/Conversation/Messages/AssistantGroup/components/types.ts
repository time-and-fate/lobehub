import type { AssistantGroupSemanticBlock } from '@lobechat/conversation-flow';

export interface RenderableAssistantContentBlock extends AssistantGroupSemanticBlock {
  contentOverride?: string;
  disableMarkdownStreaming?: boolean;
  domId?: string;
  hasToolsOverride?: boolean;
  renderKey?: string;
  /** One heading per source response, even when split into several rendered blocks. */
  response?: { number: number; toolCount: number };
  /** Set on the first rendered projection of a wake-up step, so its notice shows once. */
  showTaskCompletionNotice?: boolean;
}
