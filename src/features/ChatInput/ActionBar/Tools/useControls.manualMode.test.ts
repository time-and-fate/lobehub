/**
 * Manual mode (self-use branch) in the Tools popover: the picker offers the
 * capability tools, the two generation tools and the MCP rows, each of them off
 * until the agent turns it on, and keeps every other row out — other builtin
 * tools, skills, Composio and LobeHub connections, a plugin that is not MCP.
 */
import type * as LobeChatTypes from '@lobechat/types';
import type { ItemType } from '@lobehub/ui';
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { type ComposioServer, ComposioServerStatus } from '@/store/tool/slices/composioStore/types';
import {
  type LobehubSkillServer,
  LobehubSkillStatus,
} from '@/store/tool/slices/lobehubSkillStore/types';

import { useControls } from './useControls';

type ChatConfig = Record<string, unknown> | undefined;

const MANUAL: ChatConfig = { enableAgentMode: false, searchMode: 'off', toolMode: 'chat' };

const mocks = vi.hoisted(() => ({
  agentId: 'agent-1',
  chatConfig: undefined as ChatConfig,
  composioEnabled: false,
  composioServers: [] as Pick<ComposioServer, 'identifier' | 'status'>[],
  connectors: [] as Array<{
    identifier: string;
    isEnabled?: boolean;
    metadata: { mountedByAgentId?: string };
    sourceType: 'custom';
    status?: string;
  }>,
  installed: [] as Array<{ identifier: string; runtimeType?: string; title: string; type: string }>,
  lobehubEnabled: false,
  lobehubSkillServers: [] as LobehubSkillServer[],
  memoryEnabled: false,
  // Whether the model searches on its own (self-use branch), and whether that cannot be turned off.
  modelSearch: { locked: false, offered: false },
  plugins: [] as { identifier: string; mode: string }[],
  updateConfig: vi.fn(),
}));

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock('../../hooks/useAgentId', () => ({ useAgentId: () => mocks.agentId }));
vi.mock('../../hooks/useEffectiveModel', () => ({
  useEffectiveModel: () => ({ model: 'model', provider: 'provider' }),
}));
vi.mock('../../hooks/useUpdateAgentConfig', () => ({
  useUpdateAgentConfig: () => ({ updateAgentConfig: mocks.updateConfig }),
}));
vi.mock('../Memory/useMemoryEnabled', () => ({ useMemoryEnabled: () => mocks.memoryEnabled }));
vi.mock('@/features/Workspace/useWorkspaceAwareNavigate', () => ({
  useWorkspaceAwareNavigate: () => vi.fn(),
}));
vi.mock('@/features/Connectors/CustomConnectorModal/useConnectorConfigure', () => ({
  useConnectorConfigure: () => () => undefined,
}));
vi.mock('@/hooks/useFetchInstalledPlugins', () => ({ useFetchInstalledPlugins: vi.fn() }));
vi.mock('@/hooks/usePermission', () => ({ usePermission: () => ({ allowed: true }) }));
vi.mock('@/store/agent', () => ({
  useAgentStore: Object.assign(
    (selector: (state: unknown) => unknown) => selector({ agentMap: {} }),
    { getState: () => ({}) },
  ),
}));
// The mode is read from one config, as in production: the helpers of
// `@lobechat/types` decide what it means.
vi.mock('@/store/agent/selectors', async () => {
  const { isManualModeConfig } = await vi.importActual<typeof LobeChatTypes>('@lobechat/types');
  return {
    agentByIdSelectors: {
      getAgentConfigById: () => () => ({ chatConfig: mocks.chatConfig, plugins: mocks.plugins }),
      getAgentPluginsById: () => () => [],
      isManualModeById: () => () => isManualModeConfig(mocks.chatConfig),
    },
    chatConfigByIdSelectors: {
      getSearchModeById: () => () => mocks.chatConfig?.searchMode || 'auto',
      getUseModelBuiltinSearchById: () => () => mocks.chatConfig?.useModelBuiltinSearch === true,
      isChatModeById: () => () => isManualModeConfig(mocks.chatConfig),
    },
  };
});
vi.mock('@/store/aiInfra', () => ({
  aiModelSelectors: {
    isModelBuiltinSearchInternal: () => () => mocks.modelSearch.locked,
    isModelHasBuiltinSearchConfig: () => () => mocks.modelSearch.offered,
    isModelSupportToolUse: () => () => true,
  },
  aiProviderSelectors: {
    isProviderHasBuiltinSearchConfig: () => () => false,
    providerConfigById: () => () => undefined,
  },
  useAiInfraStore: (selector: (state: unknown) => unknown) => selector({}),
}));
vi.mock('@/store/serverConfig', () => ({
  serverConfigSelectors: {
    enableComposio: () => mocks.composioEnabled,
    enableLobehubSkill: () => mocks.lobehubEnabled,
  },
  useServerConfigStore: (selector: (state: unknown) => unknown) => selector({}),
}));
vi.mock('@/store/tool', () => ({
  useToolStore: (selector: (state: unknown) => unknown) =>
    selector({
      composioServers: mocks.composioServers,
      connectors: mocks.connectors,
      installedPlugins: mocks.installed,
      isConnectorsInit: true,
      lobehubSkillServers: mocks.lobehubSkillServers,
      uninstalledBuiltinTools: [],
      useFetchAgentSkills: vi.fn(),
      useFetchLobehubSkillConnections: vi.fn(),
      useFetchUninstalledBuiltinTools: vi.fn(),
      useFetchUserComposioConnections: vi.fn(),
    }),
}));
vi.mock('@/store/tool/selectors', () => ({
  agentSkillsSelectors: {
    getMarketAgentSkills: () => [
      { id: 'market-row', identifier: 'excel-analysis', name: 'Excel Analysis', source: 'market' },
    ],
    getUserAgentSkills: () => [],
  },
  builtinToolSelectors: {
    fixedDisplayMetaList: () => () => [],
    installedBuiltinSkills: () => [
      { identifier: 'lobe-artifacts', name: 'Artifacts' },
      { identifier: 'lobehub', name: 'LobeHub' },
    ],
    metaList: () => [
      { identifier: 'lobe-calculator', meta: { title: 'Builtin Tool' } },
      { identifier: 'lobe-image-generation', meta: { title: 'Image Generation' } },
      { identifier: 'lobe-video-generation', meta: { title: 'Video Generation' } },
      { identifier: 'lobe-artifacts', meta: { title: 'Artifacts' } },
    ],
    metaListIncludingHidden: () => [
      { identifier: 'lobe-calculator', meta: { title: 'Builtin Tool' } },
      { identifier: 'lobe-image-generation', meta: { title: 'Image Generation' } },
      { identifier: 'lobe-video-generation', meta: { title: 'Video Generation' } },
      { identifier: 'lobe-artifacts', meta: { title: 'Artifacts' } },
    ],
  },
  composioStoreSelectors: { getServers: () => mocks.composioServers },
  lobehubSkillStoreSelectors: { getServers: () => mocks.lobehubSkillServers },
  pluginSelectors: { installedPluginMetaList: () => mocks.installed },
}));
vi.mock(
  '@/store/tool/slices/connector',
  async () => import('@/store/tool/slices/connector/selectors'),
);

const leafKeys = (items: ItemType[]): string[] =>
  items.flatMap((item) => {
    if (!item || item.type === 'divider') return [];
    if ('children' in item) return leafKeys(item.children ?? []);
    return [String(item.key)];
  });

/** Everything the library holds in these tests, in the picker's own order. */
const FULL_INVENTORY = [
  'lobe-user-memory',
  'lobe-web-browsing',
  'lobe-calculator',
  'lobe-image-generation',
  'lobe-video-generation',
  'vercel',
  'gmail',
  'community-mcp',
  'cli-plugin',
  'legacy-mcp',
  'free',
];

const MANUAL_INVENTORY = [
  'lobe-user-memory',
  'lobe-web-browsing',
  'lobe-image-generation',
  'lobe-video-generation',
  'community-mcp',
  'legacy-mcp',
  'free',
];

/** The picker's list as `[group key, rows]` pairs; a group with no row is left out. */
const groupRows = (items: ItemType[]): Array<[string, string[]]> =>
  items.flatMap((item) =>
    item && 'children' in item
      ? [[String(item.key), leafKeys(item.children ?? [])] as [string, string[]]]
      : [],
  );

const renderPicker = (options?: Parameters<typeof useControls>[0]) => {
  const { result, rerender } = renderHook(() => useControls(options));
  return {
    enabledIds: () =>
      result.current.toolOptions.filter((tool) => tool.enabled).map((tool) => tool.id),
    ids: () => result.current.toolOptions.map((tool) => tool.id),
    /** What the last toggle wrote, put back into the store the picker reads. */
    async toggle(id: string, mode: 'auto' | 'disabled') {
      await act(() => result.current.setPolicy(id, mode));
      const [write] = mocks.updateConfig.mock.lastCall!;
      if (write.plugins) mocks.plugins = write.plugins;
      if (write.chatConfig) mocks.chatConfig = { ...mocks.chatConfig, ...write.chatConfig };
      rerender();
      return result.current.toolOptions.find((tool) => tool.id === id)?.enabled;
    },
    result,
  };
};

describe('chat input tool picker in manual mode', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.agentId = 'agent-1';
    mocks.chatConfig = MANUAL;
    mocks.composioEnabled = true;
    mocks.composioServers = [{ identifier: 'gmail', status: ComposioServerStatus.ACTIVE }];
    mocks.connectors = [
      {
        identifier: 'free',
        isEnabled: true,
        metadata: {},
        sourceType: 'custom',
        status: 'connected',
      },
    ];
    mocks.installed = [
      { identifier: 'community-mcp', runtimeType: 'mcp', title: 'Community MCP', type: 'plugin' },
      { identifier: 'cli-plugin', runtimeType: 'cli', title: 'CLI Plugin', type: 'plugin' },
      {
        identifier: 'legacy-mcp',
        runtimeType: 'mcp',
        title: 'Legacy Custom MCP',
        type: 'customPlugin',
      },
    ];
    mocks.lobehubEnabled = true;
    mocks.lobehubSkillServers = [
      {
        identifier: 'vercel',
        isConnected: true,
        name: 'Vercel',
        status: LobehubSkillStatus.CONNECTED,
      },
    ];
    mocks.memoryEnabled = false;
    mocks.modelSearch = { locked: false, offered: false };
    mocks.plugins = [];
  });

  afterEach(cleanup);

  it('offers only the capability tools, the generation tools and MCP', () => {
    const picker = renderPicker();

    expect(picker.ids()).toEqual(MANUAL_INVENTORY);
    expect(picker.result.current.totalCount).toBe(MANUAL_INVENTORY.length);
    expect(picker.result.current.autoCount).toBe(0);
    expect(picker.result.current.marketHeader.props.empty).toBe(false);
  });

  // ROOT CAUSE (self-use branch): the list is short, but every row of a new
  // agent is off, and the disabled rows sat behind a filter — so the panel a
  // user opened first showed one empty group, as if nothing could be turned on.
  it('shows the enabled and the disabled rows together, with no filter in front of them', async () => {
    mocks.memoryEnabled = true;
    const picker = renderPicker();
    expect(await picker.toggle('lobe-image-generation', 'auto')).toBe(true);

    const expectedGroups = [
      ['auto', ['lobe-user-memory', 'lobe-image-generation']],
      [
        'disabled',
        ['lobe-web-browsing', 'lobe-video-generation', 'community-mcp', 'legacy-mcp', 'free'],
      ],
    ];
    expect(picker.result.current.marketHeader.props.showFilter).toBe(false);
    expect(groupRows(picker.result.current.marketItems)).toEqual(expectedGroups);

    // The filter is not offered, and changing it changes nothing.
    act(() => picker.result.current.marketHeader.props.onFilterChange('disabled'));
    expect(groupRows(picker.result.current.marketItems)).toEqual(expectedGroups);
  });

  it('lists the whole list under Disabled when nothing is on', () => {
    const picker = renderPicker();

    expect(groupRows(picker.result.current.marketItems)).toEqual([['disabled', MANUAL_INVENTORY]]);
  });

  it('lists no other row, nor through search', () => {
    const picker = renderPicker();

    expect(groupRows(picker.result.current.marketItems)).toEqual([['disabled', MANUAL_INVENTORY]]);

    for (const query of ['Calculator', 'Gmail', 'Vercel', 'CLI', 'Excel', 'Artifacts']) {
      act(() => picker.result.current.marketHeader.props.onSearchChange(query));
      expect(leafKeys(picker.result.current.marketItems), query).toEqual([]);
    }
  });

  it('keeps every other row off, even when the agent holds a switch for it', () => {
    mocks.plugins = [
      { identifier: 'lobe-calculator', mode: 'auto' },
      { identifier: 'gmail', mode: 'auto' },
      { identifier: 'vercel', mode: 'auto' },
      { identifier: 'cli-plugin', mode: 'auto' },
    ];

    const picker = renderPicker();

    expect(picker.ids()).toEqual(MANUAL_INVENTORY);
    expect(picker.enabledIds()).toEqual([]);
    expect(picker.result.current.autoCount).toBe(0);
  });

  it('turns a generation tool, an MCP plugin and an MCP connector on and off', async () => {
    const picker = renderPicker();
    for (const id of ['lobe-image-generation', 'community-mcp', 'legacy-mcp', 'free']) {
      expect(picker.result.current.toolOptions.find((tool) => tool.id === id)?.enabled, id).toBe(
        false,
      );
      expect(await picker.toggle(id, 'auto'), id).toBe(true);
      expect(await picker.toggle(id, 'disabled'), id).toBe(false);
    }
  });

  it('groups only the rows it offers and turned on under the enabled sections', async () => {
    mocks.plugins = [
      { identifier: 'lobe-calculator', mode: 'auto' },
      { identifier: 'gmail', mode: 'auto' },
      { identifier: 'cli-plugin', mode: 'auto' },
    ];
    const picker = renderPicker({ enabledOnly: true });
    await picker.toggle('community-mcp', 'auto');
    await picker.toggle('free', 'auto');
    await picker.toggle('lobe-image-generation', 'auto');

    const sections = picker.result.current.enabledSections;
    expect(sections.map((section) => [section.key, leafKeys(section.items)])).toEqual([
      ['builtin', ['lobe-image-generation']],
      ['community', ['community-mcp']],
      ['custom', ['free']],
    ]);
    expect(picker.result.current.autoCount).toBe(3);
  });

  it('counts memory and web browsing by their own switches', () => {
    mocks.memoryEnabled = true;
    mocks.chatConfig = { ...MANUAL, searchMode: 'auto' };

    const picker = renderPicker();

    expect(picker.enabledIds()).toEqual(['lobe-user-memory', 'lobe-web-browsing']);
    expect(picker.result.current.autoCount).toBe(2);
    // Enabled rows first, then the disabled ones.
    expect(leafKeys(picker.result.current.marketItems)).toEqual([
      'lobe-user-memory',
      'lobe-web-browsing',
      'lobe-image-generation',
      'lobe-video-generation',
      'community-mcp',
      'legacy-mcp',
      'free',
    ]);
  });

  it('keeps the whole inventory in Agent mode', () => {
    mocks.chatConfig = { enableAgentMode: true, toolMode: 'agent' };

    const picker = renderPicker();

    expect(picker.ids()).toEqual(FULL_INVENTORY);
    expect(picker.result.current.totalCount).toBe(FULL_INVENTORY.length);
    // Agent mode turns the builtin tools, the connections and the plugins on by
    // default; only a user-defined MCP waits for the agent.
    expect(picker.enabledIds()).toEqual([
      'lobe-web-browsing',
      'lobe-calculator',
      'lobe-image-generation',
      'lobe-video-generation',
      'vercel',
      'gmail',
      'community-mcp',
      'cli-plugin',
    ]);
  });

  // ROOT CAUSE (self-use branch): the search a model does on its own was a
  // switch inside the web browsing row's settings, so the list showed a single
  // "Web browsing" entry and the two searches read as one switch.
  it('gives the search a model does on its own a row apart from web browsing', async () => {
    mocks.modelSearch.offered = true;
    const picker = renderPicker();
    const row = 'lobe-model-builtin-search';

    expect(picker.ids()).toEqual([
      ...MANUAL_INVENTORY.slice(0, 2),
      row,
      ...MANUAL_INVENTORY.slice(2),
    ]);
    expect(picker.enabledIds()).toEqual([]);

    // It alone moves to the enabled group; the web browsing tool stays disabled.
    expect(await picker.toggle(row, 'auto')).toBe(true);
    expect(mocks.chatConfig).toMatchObject({ searchMode: 'off', useModelBuiltinSearch: true });
    expect(groupRows(picker.result.current.marketItems)).toEqual([
      ['auto', [row]],
      ['disabled', MANUAL_INVENTORY],
    ]);

    // And the web browsing tool's switch leaves it alone.
    expect(await picker.toggle('lobe-web-browsing', 'auto')).toBe(true);
    expect(mocks.chatConfig).toMatchObject({ searchMode: 'auto', useModelBuiltinSearch: true });
    expect(await picker.toggle(row, 'disabled')).toBe(false);
    expect(mocks.chatConfig).toMatchObject({ searchMode: 'auto', useModelBuiltinSearch: false });
  });

  it('keeps that row on and fixed for a model that cannot stop searching', async () => {
    mocks.modelSearch = { locked: true, offered: true };
    const row = 'lobe-model-builtin-search';

    const picker = renderPicker();

    expect(picker.enabledIds()).toEqual([row]);
    expect(picker.result.current.toolOptions.find((tool) => tool.id === row)?.canDisable).toBe(
      false,
    );
    expect(await picker.toggle(row, 'disabled')).toBe(true);
  });

  it('leaves the row out for a model without a search of its own', () => {
    const picker = renderPicker();

    expect(picker.ids()).toEqual(MANUAL_INVENTORY);
  });
});
