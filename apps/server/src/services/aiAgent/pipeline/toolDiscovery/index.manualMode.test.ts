/**
 * Manual mode (self-use branch) through the real `discoverTools`: what a
 * manual agent's run may reach — the capability tools behind their gates and
 * the MCP connectors on its list — and what never reaches it: an execution
 * environment, another builtin tool, a skill, a Composio toolkit, a plugin
 * that is not MCP, a turn-scoped injection or the self-feedback tool.
 */
import { SELF_FEEDBACK_INTENT_IDENTIFIER } from '@lobechat/builtin-tool-self-iteration';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type * as MechaModule from '@/server/modules/Mecha';
import { createServerAgentToolsEngine } from '@/server/modules/Mecha';
import { getScopedOnlineDevices } from '@/server/services/deviceGateway/scopedDevices';
import {
  buildConnectorOwnershipPrompt,
  collectBorrowedConnectors,
} from '@/server/utils/connectorAttribution';

import { discoverTools } from '.';

vi.mock('@/business/client/model-bank/loadModels', () => ({
  loadModels: vi.fn().mockResolvedValue([]),
}));
vi.mock('@/server/services/agentSignal/featureGate', () => ({
  isAgentSignalEnabledForUser: vi.fn().mockResolvedValue(true),
}));
vi.mock('@/database/models/aiModel', () => ({
  AiModelModel: class {
    findByIdAndProvider = vi.fn().mockResolvedValue(undefined);
  },
}));
vi.mock('@/database/models/aiProvider', () => ({
  AiProviderModel: class {
    findById = vi.fn().mockResolvedValue(undefined);
  },
}));
vi.mock('@/database/models/project', () => ({
  ProjectModel: class {
    findById = vi.fn(async (id: string) => ({ coordinatorAgentId: 'coordinator-1', id }));
    getEnabledKnowledgeBaseIds = vi.fn(async () => []);
    resolveCoordinatorAgents = vi.fn(async (items: unknown[]) => items);
  },
}));
vi.mock('@/database/models/connectorTool', () => ({
  ConnectorToolModel: class {
    static forEvaluation() {
      return new this();
    }
    queryByConnector = vi.fn(async () => []);
  },
}));
vi.mock('@/server/services/connector/refresh', () => ({
  buildLastSyncedAtMap: vi.fn().mockReturnValue(new Map()),
  scheduleStaleConnectorToolsRefresh: vi.fn(),
}));
const { deviceGatewayState } = vi.hoisted(() => ({
  deviceGatewayState: { isConfigured: false },
}));
vi.mock('@/server/services/deviceGateway', () => ({
  deviceGateway: {
    get isConfigured() {
      return deviceGatewayState.isConfigured;
    },
  },
}));
vi.mock('@/server/services/deviceGateway/scopedDevices', () => ({
  getRunSelectableDevices: vi.fn(async (_db, _userId, _workspaceId, scoped) => scoped ?? []),
  getScopedOnlineDevices: vi.fn().mockResolvedValue([]),
}));
vi.mock('@/server/utils/connectorAttribution', () => ({
  buildConnectorOwnershipPrompt: vi.fn().mockReturnValue(''),
  collectBorrowedConnectors: vi.fn().mockReturnValue([]),
  resolveUserDisplayMap: vi.fn().mockResolvedValue(new Map()),
}));
// Pin the gatekeeper so the run does not depend on the developer's key.
const gateKeeper = vi.hoisted(() => ({ decrypt: () => {} }));
vi.mock('@/server/modules/KeyVaultsEncrypt', () => ({
  KeyVaultsGateKeeper: { initWithEnvKey: vi.fn().mockResolvedValue(gateKeeper) },
}));
vi.mock('@/server/modules/Mecha', async (importOriginal) => {
  const actual = await importOriginal<typeof MechaModule>();
  return {
    ...actual,
    createServerAgentToolsEngine: vi.fn(actual.createServerAgentToolsEngine),
  };
});

const skillManifest = (identifier: string) => ({
  api: [
    {
      description: `${identifier} api`,
      name: 'doThing',
      parameters: { properties: {}, type: 'object' },
    },
  ],
  identifier,
  meta: { title: identifier },
  type: 'builtin',
});

/** A user-level installed MCP plugin, shaped like `PluginModel.query()`. */
const installedMcpPlugin = (identifier: string) => ({
  customParams: { mcp: { type: 'http' } },
  identifier,
  manifest: {
    api: [
      {
        description: `${identifier} tool`,
        name: 'sendMessage',
        parameters: { properties: {}, type: 'object' },
      },
    ],
    identifier,
    meta: { title: identifier },
    type: 'mcp',
  },
  runtimeType: 'mcp',
});

/** A user-defined MCP connector with two rows, as `resolveToolSets` returns them. */
const GITHUB_SHARED_ROW = {
  credentials: null,
  id: 'conn-shared',
  identifier: 'github',
  isEnabled: true,
  mcpConnectionType: 'http',
  mcpServerUrl: 'https://mcp.example/shared',
  metadata: {},
  name: 'GitHub',
  status: 'connected',
  toolIdentifier: 'github',
  visibility: 'public',
};
const GITHUB_ROWS = [
  GITHUB_SHARED_ROW,
  // The owner's private row: same connector, its own tool prefix.
  {
    ...GITHUB_SHARED_ROW,
    id: 'conn-mine',
    mcpServerUrl: 'https://mcp.example/mine',
    toolIdentifier: 'github-abcd1234',
    visibility: 'private',
  },
];
const GITHUB_TOOLS = [
  {
    inputSchema: { properties: {}, type: 'object' },
    permission: 'auto',
    toolName: 'list_issues',
    userConnectorId: 'conn-shared',
  },
  {
    inputSchema: { properties: {}, type: 'object' },
    permission: 'auto',
    toolName: 'create_issue',
    userConnectorId: 'conn-mine',
  },
];

const MANUAL = { enableAgentMode: false, searchMode: 'off', toolMode: 'chat' };

interface RunOptions {
  agentConfig?: Record<string, unknown>;
  appContext?: Record<string, unknown>;
  canUseDevice?: boolean;
  input?: Record<string, unknown>;
}

const run = (options: RunOptions = {}) =>
  discoverTools(
    {
      agentDocumentsService: { hasDocuments: vi.fn().mockResolvedValue(false) },
      composioService: {
        getComposioManifests: vi.fn().mockResolvedValue([skillManifest('composio-gmail')]),
      },
      connectorModel: {
        resolveAll: vi.fn().mockResolvedValue([]),
        resolveByIdentifiers: vi.fn().mockResolvedValue([]),
        resolveToolSets: vi.fn(async (_target: unknown, ids?: string[]) =>
          !ids || ids.includes('github') ? GITHUB_ROWS : [],
        ),
      },
      connectorToolModel: {
        queryAllByConnectorIds: vi.fn().mockResolvedValue(GITHUB_TOOLS),
        queryByConnector: vi.fn().mockResolvedValue([]),
      },
      db: {} as never,
      getMarketService: vi.fn().mockResolvedValue({
        getLobehubSkillManifests: vi.fn().mockResolvedValue([skillManifest('lobehub-notion')]),
      }),
      messageModel: { update: vi.fn() },
      pluginModel: { query: vi.fn().mockResolvedValue([installedMcpPlugin('community-mcp')]) },
      userId: 'user-1',
    } as never,
    {
      agentConfig: { chatConfig: MANUAL, id: 'agent-1', plugins: [], ...options.agentConfig },
      appContext: options.appContext,
      assistantMessageId: 'assistant-1',
      autoSkillIds: [],
      canUseDevice: options.canUseDevice ?? false,
      model: 'test-model',
      prompt: 'hello',
      provider: 'test-provider',
      resolvedAgentId: 'agent-1',
      runFacts: {
        deviceSystemInfo: vi.fn().mockResolvedValue(undefined),
        userPreference: vi.fn().mockResolvedValue(undefined),
      },
      topicId: undefined,
    } as never,
    {
      disabledPluginIds: [],
      globalMemoryEnabled: false,
      hasMentionedAgents: false,
      isFixedDeviceTarget: false,
      loadHistoryMessages: vi.fn().mockResolvedValue([]),
      throwIfExecutionAborted: vi.fn(),
      ...options.input,
    } as never,
  );

/** Every tool the run lists, without the per-tool suffix: `id____api____source`. */
const toolSetOf = (result: Awaited<ReturnType<typeof discoverTools>>) => ({
  enabled: [...result.toolsResult.enabledToolIds].sort(),
  functions: [
    ...new Set((result.tools ?? []).map((tool) => tool.function.name.split('____')[0])),
  ].sort(),
});

beforeEach(() => {
  deviceGatewayState.isConfigured = false;
  vi.mocked(getScopedOnlineDevices).mockReset().mockResolvedValue([]);
  vi.mocked(collectBorrowedConnectors).mockReset().mockReturnValue([]);
  vi.mocked(buildConnectorOwnershipPrompt).mockReset().mockReturnValue('');
  vi.mocked(createServerAgentToolsEngine).mockClear();
});

describe('discoverTools in manual mode', () => {
  const plugins = [
    'lobe-image-generation',
    'lobe-local-system',
    'lobe-activator',
    'lobehub-notion',
    'composio-gmail',
    'community-mcp',
    'github',
    { identifier: 'lobe-video-generation', mode: 'disabled' },
  ];

  it('offers the capability tools and the MCP connectors on the list, and nothing else', async () => {
    const result = await run({ agentConfig: { plugins } });

    expect([...result.agentPlugins].sort()).toEqual([
      'community-mcp',
      'github',
      'lobe-image-generation',
    ]);
    const { enabled, functions } = toolSetOf(result);
    expect(enabled).toEqual([
      'community-mcp',
      'github',
      'github-abcd1234',
      'lobe-image-generation',
    ]);
    expect(functions).toEqual([
      'community-mcp',
      'github',
      'github-abcd1234',
      'lobe-image-generation',
    ]);
  });

  it('resolves to no execution environment, with a gateway and an online device', async () => {
    deviceGatewayState.isConfigured = true;
    vi.mocked(getScopedOnlineDevices).mockResolvedValue([
      { deviceId: 'dev-1', online: true, scope: 'personal' },
    ] as never);

    const result = await run({
      agentConfig: { agencyConfig: { executionTarget: 'auto' }, plugins },
      canUseDevice: true,
    });

    expect(result.executionPlan).toEqual({ kind: 'none', target: 'none' });
    expect(result.activeDeviceId).toBeUndefined();
    expect(toolSetOf(result).enabled).not.toContain('lobe-remote-device');
    expect(toolSetOf(result).enabled).not.toContain('lobe-local-system');
  });

  it('limits the tool schemas and instructions to the read APIs for inherited memory', async () => {
    const { tools, toolManifestMap } = await run({ input: { globalMemoryEnabled: true } });
    expect(tools?.map((tool) => tool.function.name).sort()).toEqual([
      'lobe-user-memory____queryTaxonomyOptions',
      'lobe-user-memory____searchUserMemory',
    ]);
    expect(toolManifestMap['lobe-user-memory'].systemRole).toContain('read-only');
  });

  it('adds a capability tool only once its gate is open', async () => {
    const closed = toolSetOf(await run({ agentConfig: { plugins: ['github'] } }));
    expect(closed.enabled).toEqual(['github', 'github-abcd1234']);

    const open = toolSetOf(
      await run({
        agentConfig: {
          chatConfig: { ...MANUAL, searchMode: 'auto' },
          knowledgeBases: [{ enabled: true }],
          plugins: ['github'],
        },
        input: { globalMemoryEnabled: true },
      }),
    );
    expect(open.enabled).toEqual([
      'github',
      'github-abcd1234',
      'lobe-knowledge-base',
      'lobe-user-memory',
      'lobe-web-browsing',
    ]);
  });

  it('drops what a turn injects for an Agent-mode run', async () => {
    const result = await run({
      appContext: { projectId: 'project-1' },
      input: { botContext: { platform: 'discord' }, hasMentionedAgents: true },
    });
    const { enabled } = toolSetOf(result);

    for (const id of [
      'builtin-artboard',
      'builtin-message',
      'builtin-project',
      'lobe-agent-management',
      'lobe-task',
    ]) {
      expect(result.agentPlugins, id).not.toContain(id);
      expect(enabled, id).not.toContain(id);
    }
    expect(enabled).toEqual([]);
  });

  it('does not inject the self-feedback tool', async () => {
    expect(toolSetOf(await run()).enabled).not.toContain(SELF_FEEDBACK_INTENT_IDENTIFIER);

    // The same run in Agent mode does get it, so the assertion above is about the mode.
    const agentMode = await run({ agentConfig: { chatConfig: { enableAgentMode: true } } });
    expect(toolSetOf(agentMode).enabled).toContain(SELF_FEEDBACK_INTENT_IDENTIFIER);
  });

  it('leaves an exact toolset alone', async () => {
    const result = await run({ input: { exclusivePluginIds: ['lobe-verify'] } });

    expect(result.agentPlugins).toEqual(['lobe-verify']);
    expect(toolSetOf(result).enabled).not.toContain('lobe-image-generation');
  });

  it('leaves the custom toolset of a focused builtin agent alone', async () => {
    const result = await run({
      agentConfig: {
        chatConfig: { enableAgentMode: false, toolMode: 'custom' },
        plugins: ['lobe-verify'],
      },
    });

    expect(result.agentPlugins).toEqual(['lobe-verify']);
    expect(toolSetOf(result).enabled).toContain('lobe-verify');
  });
});
