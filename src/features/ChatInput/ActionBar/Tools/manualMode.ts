import { ImageGenerationManifest } from '@lobechat/builtin-tool-image-generation';
import { VideoGenerationManifest } from '@lobechat/builtin-tool-video-generation';

/**
 * The builtin tools that have a row of their own in manual mode (self-use
 * branch): the two a user opts into. Memory and web browsing have their own
 * capability rows, and knowledge base and attachments follow what the
 * conversation carries, so none of them is listed here.
 */
export const MANUAL_MODE_BUILTIN_TOOL_IDS: readonly string[] = [
  ImageGenerationManifest.identifier,
  VideoGenerationManifest.identifier,
];

export interface ManualModeToolSource {
  identifier: string;
  runtimeType?: string | null;
}

/**
 * The identifiers of the Tools popover's rows that manual mode offers: the
 * opt-in generation tools, the MCP connectors the agent may load, and the
 * installed plugins served over MCP. Skills, LobeHub connections, Composio
 * toolkits, plugins that are not MCP and every other builtin tool stay out.
 *
 * This mirrors what the server keeps for a manual run
 * (`toolDiscovery/manualMode.ts`); the two must agree, or the popover would
 * offer a row the run ignores or hide one it still honours.
 */
export const collectManualModeToolIds = ({
  connectors,
  plugins,
}: {
  connectors: readonly ManualModeToolSource[];
  plugins: readonly ManualModeToolSource[];
}): ReadonlySet<string> =>
  new Set([
    ...MANUAL_MODE_BUILTIN_TOOL_IDS,
    ...connectors.map((connector) => connector.identifier),
    ...plugins.flatMap((plugin) => (plugin.runtimeType === 'mcp' ? [plugin.identifier] : [])),
  ]);
