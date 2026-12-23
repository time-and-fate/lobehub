// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AgentModel } from '@/database/models/agent';

import { AgentService } from './index';

vi.mock('@/business/server/platformAgents', () => ({
  getPlatformAgentDefinition: vi.fn(),
  listPlatformAgents: vi.fn(),
}));
vi.mock('@lobechat/builtin-skills', () => ({ builtinSkills: [] }));
vi.mock('@/business/agent-share', () => ({ AGENT_SHARE_ALLOWED_PROVIDERS: undefined }));
vi.mock('@/business/server/agentDefaults', () => ({
  getPersonalAgentDefaults: vi.fn().mockResolvedValue(undefined),
}));
vi.mock('@/server/globalConfig', () => ({
  getServerDefaultAgentConfig: vi.fn(() => ({})),
}));
vi.mock('@/database/models/agent', () => ({ AgentModel: vi.fn() }));
vi.mock('@/database/models/user', () => ({ UserModel: vi.fn() }));
vi.mock('@/database/models/resourcePermission', () => ({
  ResourcePermissionModel: vi.fn(),
}));
vi.mock('@/envs/redis', () => ({ getRedisConfig: vi.fn(() => ({ enabled: false })) }));

const MANUAL = {
  enableAgentMode: false,
  memory: { enabled: false },
  searchMode: 'off',
  toolMode: 'chat',
};

/** What `createAgent` hands the model for `config`, or for no config at all. */
const create = async (config?: Record<string, unknown>) => {
  const model = {
    create: vi.fn().mockResolvedValue({ id: 'agt-1', visibility: 'private' }),
    getAssignableSessionGroupVisibility: vi.fn().mockResolvedValue(undefined),
  };
  (AgentModel as any).mockImplementation(function () {
    return model;
  });

  const service = new AgentService({} as any, 'user-1');
  await service.createAgent(config ? { config: config as any } : {});

  return model.create.mock.calls[0][0] as Record<string, any>;
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe('AgentService.createAgent', () => {
  it('stores an agent created blank in manual mode, beside the default execution target', async () => {
    const blank = await create();
    expect(blank.chatConfig).toEqual(MANUAL);
    expect(blank.agencyConfig).toEqual({ executionTarget: 'auto' });

    const named = await create({ model: 'gpt-5', provider: 'openai', title: 'New agent' });
    expect(named.chatConfig).toEqual(MANUAL);
  });

  it('keeps a chat config the caller chose, and only adds the mode to it', async () => {
    const values = await create({ chatConfig: { historyCount: 4, searchMode: 'auto' } });

    expect(values.chatConfig).toEqual({ ...MANUAL, historyCount: 4, searchMode: 'auto' });
  });

  it('leaves the mode alone when the caller chose it', async () => {
    for (const chatConfig of [{ enableAgentMode: true }, { toolMode: 'custom' }]) {
      expect((await create({ chatConfig })).chatConfig).toBe(chatConfig);
    }
  });

  it.each([
    { name: 'a hidden copy', config: { virtual: true } },
    { name: 'an agent from a market', config: { marketIdentifier: 'market-1' } },
    { name: 'an agent driven by an external CLI', config: { model: 'claude-code' } },
  ])('writes no mode for $name', async ({ config }) => {
    const values = await create(config);

    expect(values.chatConfig).toBeUndefined();
  });
});
