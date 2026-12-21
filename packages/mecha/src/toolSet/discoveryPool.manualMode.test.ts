import { LobeActivatorManifest } from '@lobechat/builtin-tool-activator';
import { AttachmentsManifest } from '@lobechat/builtin-tool-attachments';
import { CloudSandboxManifest } from '@lobechat/builtin-tool-cloud-sandbox';
import { ImageGenerationManifest } from '@lobechat/builtin-tool-image-generation';
import { KnowledgeBaseManifest } from '@lobechat/builtin-tool-knowledge-base';
import { LocalSystemManifest } from '@lobechat/builtin-tool-local-system';
import { MemoryManifest } from '@lobechat/builtin-tool-memory';
import { SkillsManifest } from '@lobechat/builtin-tool-skills';
import { WebBrowsingManifest } from '@lobechat/builtin-tool-web-browsing';
import type { LobeToolManifest } from '@lobechat/context-engine';
import { createEnableChecker, ToolsEngine } from '@lobechat/context-engine';
import { describe, expect, it } from 'vitest';

import { initialToolSelection } from './discoveryPool';
import { assembleManifestPool } from './manifestPool';
import { resolveToolRules } from './resolveToolRules';
import type { ToolRuleRequest } from './types';

const MCP_IDENTIFIER = 'my-mcp';

/** One MCP connector with a single tool, in the shape `buildConnectorManifest` produces. */
const McpManifest: LobeToolManifest = {
  api: [
    {
      description: 'Look something up',
      name: 'lookup',
      parameters: { properties: {}, type: 'object' },
    },
  ],
  connector: { id: 'conn_1', identifier: MCP_IDENTIFIER },
  identifier: MCP_IDENTIFIER,
  meta: { title: 'My MCP' },
  type: 'mcp',
} as LobeToolManifest;

const isCapabilityTool = (name: string) =>
  [
    AttachmentsManifest,
    ImageGenerationManifest,
    KnowledgeBaseManifest,
    MemoryManifest,
    WebBrowsingManifest,
  ].some((manifest) => name.startsWith(`${manifest.identifier}____`));

/**
 * The functions a manual-mode run hands the model on its first call, built the
 * way the server and the browser build theirs: shared rules, the shared
 * checker, then the tools engine.
 */
const manualRequestFunctions = (overrides: Partial<ToolRuleRequest> = {}) => {
  const request: ToolRuleRequest = {
    agent: {
      chatConfig: { enableAgentMode: false, searchMode: 'off', toolMode: 'chat' },
      plugins: [MCP_IDENTIFIER],
    },
    executionTarget: 'none',
    localExecutionReady: false,
    model: { canUseFC: true },
    ...overrides,
  };
  const policy = resolveToolRules(request);
  const engine = new ToolsEngine({
    defaultToolIds: policy.defaultToolIds,
    enableChecker: createEnableChecker({
      allowExplicitActivation: policy.allowExplicitActivation,
      rules: policy.rules,
    }),
    functionCallChecker: () => request.model.canUseFC,
    manifestSchemas: assembleManifestPool(
      {
        additional: [
          McpManifest,
          AttachmentsManifest,
          CloudSandboxManifest,
          ImageGenerationManifest,
          KnowledgeBaseManifest,
          LocalSystemManifest,
          MemoryManifest,
          WebBrowsingManifest,
        ],
        builtinTools: [
          { identifier: LobeActivatorManifest.identifier, manifest: LobeActivatorManifest },
          { identifier: LocalSystemManifest.identifier, manifest: LocalSystemManifest },
          { identifier: SkillsManifest.identifier, manifest: SkillsManifest },
        ],
      },
      { excludedIdentifiers: policy.excludedIdentifiers },
    ).manifests,
  });
  const generated = engine.generateToolsDetailed({
    model: 'gpt-4',
    provider: 'openai',
    ...initialToolSelection(
      request.agent.plugins ? [...request.agent.plugins] : undefined,
      request.agent.chatConfig,
    ),
  });
  return {
    enabledToolIds: generated.enabledToolIds ?? [],
    functions: generated.tools?.map((tool) => tool.function.name) ?? [],
  };
};

describe('first-call tools in manual mode', () => {
  it('hands the model the MCP connector on the list and nothing else by default', () => {
    const { enabledToolIds, functions } = manualRequestFunctions();

    expect(enabledToolIds).toEqual([MCP_IDENTIFIER]);
    expect(functions).toEqual([`${MCP_IDENTIFIER}____lookup____mcp`]);
  });

  it('never hands over an execution tool, an activator or a skill tool, even when they are listed', () => {
    const { functions } = manualRequestFunctions({
      agent: {
        chatConfig: { enableAgentMode: false, searchMode: 'off', toolMode: 'chat' },
        plugins: [
          MCP_IDENTIFIER,
          LobeActivatorManifest.identifier,
          LocalSystemManifest.identifier,
          CloudSandboxManifest.identifier,
          SkillsManifest.identifier,
        ],
      },
      // A device is online and the run could reach it.
      executionTarget: 'local',
      localExecutionReady: true,
      runtimePluginIds: [LocalSystemManifest.identifier],
    });

    expect(functions).toEqual([`${MCP_IDENTIFIER}____lookup____mcp`]);
  });

  it('adds a capability tool only once its condition is met', () => {
    const closed = manualRequestFunctions();
    expect(closed.functions.some(isCapabilityTool)).toBe(false);

    const open = manualRequestFunctions({
      agent: {
        chatConfig: { enableAgentMode: false, searchMode: 'auto', toolMode: 'chat' },
        plugins: [MCP_IDENTIFIER],
      },
      hasEnabledKnowledgeBases: true,
      hasOversizedFiles: true,
      memoryEnabled: true,
    });
    expect(open.enabledToolIds).toEqual(
      expect.arrayContaining([
        MCP_IDENTIFIER,
        AttachmentsManifest.identifier,
        KnowledgeBaseManifest.identifier,
        MemoryManifest.identifier,
        WebBrowsingManifest.identifier,
      ]),
    );
    expect(open.enabledToolIds).not.toContain(ImageGenerationManifest.identifier);
    // Nothing beyond the connector and the four capability tools.
    expect(open.enabledToolIds).toHaveLength(5);
  });

  it('offers image generation only while it is on the list and the model can use it', () => {
    const manual = {
      chatConfig: {
        enableAgentMode: false as const,
        searchMode: 'off' as const,
        toolMode: 'chat' as const,
      },
      plugins: [MCP_IDENTIFIER, ImageGenerationManifest.identifier],
    };

    expect(manualRequestFunctions({ agent: manual }).enabledToolIds).toContain(
      ImageGenerationManifest.identifier,
    );
    expect(
      manualRequestFunctions({
        agent: manual,
        model: { canUseFC: true, hasImageOutput: true },
      }).enabledToolIds,
    ).not.toContain(ImageGenerationManifest.identifier);
  });

  it('honours an explicit activation no more than the rules allow', () => {
    // `activatableToolIds` re-checks earlier activations with this context.
    const request: ToolRuleRequest = {
      agent: {
        chatConfig: { enableAgentMode: false, searchMode: 'off', toolMode: 'chat' },
        plugins: [MCP_IDENTIFIER],
      },
      executionTarget: 'none',
      localExecutionReady: false,
      model: { canUseFC: true },
    };
    const policy = resolveToolRules(request);
    const engine = new ToolsEngine({
      defaultToolIds: policy.defaultToolIds,
      enableChecker: createEnableChecker({
        allowExplicitActivation: policy.allowExplicitActivation,
        rules: policy.rules,
      }),
      functionCallChecker: () => true,
      manifestSchemas: assembleManifestPool({
        additional: [McpManifest, LocalSystemManifest, WebBrowsingManifest],
        builtinTools: [
          { identifier: LobeActivatorManifest.identifier, manifest: LobeActivatorManifest },
        ],
      }).manifests,
    });

    // Activated in an earlier turn, when the agent was still in Agent mode.
    const reactivated = engine.generateToolsDetailed({
      context: { isExplicitActivation: true },
      model: 'gpt-4',
      provider: 'openai',
      skipDefaultTools: true,
      toolIds: [
        MCP_IDENTIFIER,
        LocalSystemManifest.identifier,
        LobeActivatorManifest.identifier,
        WebBrowsingManifest.identifier,
      ],
    });

    expect(reactivated.enabledToolIds).toEqual([MCP_IDENTIFIER]);
  });

  it('hands a model that cannot call functions no tool at all', () => {
    expect(manualRequestFunctions({ model: { canUseFC: false } }).functions).toEqual([]);
  });
});
