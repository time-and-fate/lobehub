import { AttachmentsManifest } from '@lobechat/builtin-tool-attachments';
import { ImageGenerationManifest } from '@lobechat/builtin-tool-image-generation';
import { KnowledgeBaseManifest } from '@lobechat/builtin-tool-knowledge-base';
import { MemoryManifest } from '@lobechat/builtin-tool-memory';
import { VideoGenerationManifest } from '@lobechat/builtin-tool-video-generation';
import { WebBrowsingManifest } from '@lobechat/builtin-tool-web-browsing';
import { chatModeAllowedToolIds, isBuiltinToolIdentifier } from '@lobechat/builtin-tools';

/**
 * Whether an identifier from a manual-mode agent's list may be offered to the
 * model. Manual mode (self-use branch) offers a builtin tool only when it is
 * one of the capability tools; an identifier outside the builtin registry —
 * an MCP connector, for instance — is the user's own choice, and the host
 * narrows that part of the list with what it knows about the source.
 */
export const isManualModeListIdentifier = (identifier: string): boolean =>
  !isBuiltinToolIdentifier(identifier) || chatModeAllowedToolIds.includes(identifier);

const enableAll = (ids: readonly string[]) => Object.fromEntries(ids.map((id) => [id, true]));

export interface ManualModeRulesParams {
  /** An attached or agent-assigned file is sent as a preview the model can page through. */
  attachmentsEnabled: boolean | undefined;
  /** The generation tools are opt-in: they count only while they are on the agent's list. */
  imageGenerationEnabled: boolean;
  /** The agent has at least one enabled knowledge base to search. */
  knowledgeBaseEnabled: boolean | undefined;
  /** Memory is on for this run, as the host resolved it. */
  memoryEnabled: boolean | undefined;
  /** The agent's list, already collapsed from its tri-state entries. */
  pinnedPluginIds: readonly string[];
  /** Search is on for this run: the model's own search tool or the web-browsing tool. */
  searchEnabled: boolean;
  videoGenerationEnabled: boolean;
}

/**
 * The enable rules of manual mode: no always-on tools, no activator and no
 * runtime injection. What the agent's list may contribute is decided by
 * {@link isManualModeListIdentifier}; the conditional capability tools keep
 * the gates they have in Agent mode, so nothing here depends on the host.
 */
export const resolveManualModeRules = ({
  attachmentsEnabled,
  imageGenerationEnabled,
  knowledgeBaseEnabled,
  memoryEnabled,
  pinnedPluginIds,
  searchEnabled,
  videoGenerationEnabled,
}: ManualModeRulesParams): Record<string, boolean> => ({
  ...enableAll(pinnedPluginIds.filter(isManualModeListIdentifier)),
  [AttachmentsManifest.identifier]: attachmentsEnabled ?? false,
  ...(pinnedPluginIds.includes(ImageGenerationManifest.identifier) && {
    [ImageGenerationManifest.identifier]: imageGenerationEnabled,
  }),
  ...(pinnedPluginIds.includes(VideoGenerationManifest.identifier) && {
    [VideoGenerationManifest.identifier]: videoGenerationEnabled,
  }),
  [KnowledgeBaseManifest.identifier]: knowledgeBaseEnabled ?? false,
  [MemoryManifest.identifier]: memoryEnabled ?? false,
  [WebBrowsingManifest.identifier]: searchEnabled,
});
