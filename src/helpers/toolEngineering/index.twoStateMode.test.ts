import { ImageGenerationManifest } from '@lobechat/builtin-tool-image-generation';
import { MemoryManifest } from '@lobechat/builtin-tool-memory';
import { TaskManifest } from '@lobechat/builtin-tool-task';
import { describe, expect, it, vi } from 'vitest';

import { createAgentToolsEngine } from './index';

vi.mock('@/store/tool', () => ({
  getToolStoreState: () => ({
    agentConnectors: {},
    builtinSkills: [],
    builtinTools: [
      { identifier: MemoryManifest.identifier, manifest: MemoryManifest, type: 'builtin' as const },
      {
        identifier: ImageGenerationManifest.identifier,
        manifest: ImageGenerationManifest,
        type: 'builtin' as const,
      },
      {
        identifier: TaskManifest.identifier,
        manifest: TaskManifest,
        type: 'builtin' as const,
      },
    ],
    composioServers: [],
    connectors: [],
    installedPlugins: [],
    lobehubSkillServers: [],
    uninstalledBuiltinTools: [],
    uninstalledBuiltinToolsReplica: { entries: {} },
  }),
}));
vi.mock('@/store/agent', () => ({
  getAgentStoreState: () => ({
    activeAgentId: 'agent-1',
    agentMap: { 'agent-1': { chatConfig: {}, plugins: [] } },
  }),
}));
vi.mock('@/store/aiInfra', () => ({
  aiModelSelectors: {
    isModelSupportImageOutput: () => () => false,
  },
  getAiInfraStoreState: () => ({}),
}));
vi.mock('@/store/serverConfig', () => ({ getServerConfigStoreState: () => undefined }));
vi.mock('@/store/user', () => ({
  useUserStore: { getState: () => ({}) },
}));
vi.mock('@/store/user/selectors', () => ({
  settingsSelectors: {
    defaultAgentConfig: () => ({ chatConfig: {} }),
    memoryEnabled: () => false,
  },
}));
vi.mock('../getSearchConfig', () => ({
  getSearchConfig: () => ({ useApplicationBuiltinSearchTool: false }),
}));
vi.mock('../isCanUseFC', () => ({ isCanUseFC: () => true }));
vi.mock('../toolAvailability', () => ({ isToolAvailableInCurrentEnv: () => true }));

describe('createAgentToolsEngine two-state mode parity', () => {
  it('only offers read APIs for manual memory by default', () => {
    const engine = createAgentToolsEngine(
      { model: 'gpt-4', provider: 'openai' },
      undefined,
      undefined,
      {
        runAgent: { chatConfig: { toolMode: 'chat', memory: { enabled: true } }, plugins: [] },
        uninstalledBuiltinTools: [],
      },
    );
    const manifest = engine.getEnabledPluginManifests().get(MemoryManifest.identifier);
    expect(manifest?.api.map((api) => api.name).sort()).toEqual([
      'queryTaxonomyOptions',
      'searchUserMemory',
    ]);
  });

  it('invokes an opted-in on-demand builtin in custom mode without requiring a legacy pin', () => {
    const result = createAgentToolsEngine(
      { model: 'gpt-4', provider: 'openai' },
      undefined,
      undefined,
      {
        runAgent: {
          chatConfig: { toolMode: 'custom' },
          plugins: [{ builtinOverride: true, identifier: TaskManifest.identifier, mode: 'auto' }],
        },
        uninstalledBuiltinTools: [],
      },
    ).generateToolsDetailed({
      model: 'gpt-4',
      provider: 'openai',
      toolIds: [],
    });

    expect(result.enabledToolIds).toEqual([TaskManifest.identifier]);
  });

  it('enables image generation stored as mode auto in Custom and Manual modes, and defers it to the activator in Agent mode', () => {
    const run = (chatConfig: Record<string, unknown>) =>
      createAgentToolsEngine({ model: 'gpt-4', provider: 'openai' }, undefined, undefined, {
        runAgent: {
          chatConfig,
          plugins: [
            {
              builtinOverride: true,
              identifier: ImageGenerationManifest.identifier,
              mode: 'auto',
            },
          ],
        },
        uninstalledBuiltinTools: [],
      }).generateToolsDetailed({
        model: 'gpt-4',
        provider: 'openai',
        toolIds: [],
      });

    expect(run({ toolMode: 'custom' }).enabledToolIds).toContain(
      ImageGenerationManifest.identifier,
    );
    expect(run({ enableAgentMode: false }).enabledToolIds).toContain(
      ImageGenerationManifest.identifier,
    );
    expect(run({ enableAgentMode: true }).enabledToolIds).not.toContain(
      ImageGenerationManifest.identifier,
    );
  });
});
