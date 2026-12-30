import { MemoryManifest } from '@lobechat/builtin-tool-memory';
import { formatSelectedSkillsContext } from '@lobechat/context-engine';
import {
  AgentChatConfigSchema,
  type LobeAgentChatConfig,
  type UIChatMessage,
} from '@lobechat/types';
import { describe, expect, it } from 'vitest';

import { assembleManifestPool, buildConnectorManifest } from '../toolSet/manifestPool';
import { runContextEngineering } from './index';
import type { ContextSnapshot } from './types';

const user = {
  id: 'u1',
  role: 'user',
  content: 'Hello {{username}}',
  metadata: {
    sentAt: { time: '2026-12-24T10:00:00+08:00', timezone: 'Asia/Shanghai' },
    sourceDevice: { id: 'device-1', name: 'my laptop', platform: 'linux' },
  },
} as UIChatMessage;
const manual = { toolMode: 'chat', enableAgentMode: false } as const;
const snapshot = (chatConfig: LobeAgentChatConfig = manual): ContextSnapshot => ({
  agent: { chatConfig, identity: { title: 'My agent' }, systemRole: 'Use {{model}}.' },
  model: { model: 'gpt-4o', provider: 'openai', displayName: 'GPT-4o' },
  run: {
    enableAgentMode: chatConfig.enableAgentMode,
    contextReplay: { invocationId: 'a1', runtimeContext: { environment: 'none' } },
    messages: [user],
  },
  step: { workspaceContext: { appUrl: 'https://chat.example.org' } },
  variables: { username: 'Alice' },
});

describe('manual prompt', () => {
  it.each([true, false])(
    'keeps the prompt and literal conversation only, replay=%s',
    async (replay) => {
      const input = snapshot();
      if (!replay) input.run.contextReplay = undefined;
      const result = await runContextEngineering(input);
      expect(result.messages.map(({ role, content }) => [role, content])).toEqual([
        ['system', 'Use gpt-4o.'],
        ['user', user.content],
      ]);
      expect(result.metadata.contextReplaySnapshot?.changes ?? []).toEqual([]);
    },
  );

  it.each([true, false])(
    'omits only generated MCP intros and keeps definitions, replay=%s',
    async (replay) => {
      const connector = buildConnectorManifest({
        id: 'row',
        identifier: 'demo',
        isEnabled: true,
        name: 'Demo',
        tools: [{ toolName: 'search', description: 'Search the index' }],
      })!;
      const input = snapshot();
      if (!replay) input.run.contextReplay = undefined;
      input.tools = { manifests: [connector], enabledToolIds: ['demo'] };
      const result = await runContextEngineering(input);
      expect(result.messages.map((m) => m.content)).toEqual(['Use gpt-4o.', user.content]);
      if (replay)
        expect(Object.keys(result.metadata.contextReplaySnapshot!.toolDefinitions!)).toEqual([
          'demo____search____mcp',
        ]);

      input.tools.manifests = [
        connector,
        { ...connector, identifier: 'other', systemRole: 'Prefer current data.' },
      ];
      const mixed = JSON.stringify((await runContextEngineering(input)).messages);
      expect(mixed).toContain('Prefer current data.');
      expect(mixed).not.toContain('connector with');

      const agent = snapshot({ toolMode: 'agent', enableAgentMode: true });
      agent.tools = { manifests: [connector], enabledToolIds: ['demo'] };
      expect(JSON.stringify((await runContextEngineering(agent)).messages)).toContain(
        'Demo connector with 1 tools',
      );
    },
  );

  it('clears an earlier connector label on the next turn without a cleared notice', async () => {
    const connector = buildConnectorManifest({
      id: 'c1',
      identifier: 'demo',
      isEnabled: true,
      name: 'Demo',
      tools: [{ toolName: 'search', description: 'Search the index' }],
    })!;
    const input = snapshot();
    input.tools = {
      enabledToolIds: ['demo'],
      manifests: [{ ...connector, generatedConnectorDescription: undefined }],
    };
    const prior = await runContextEngineering(input);
    expect(JSON.stringify(prior.messages)).toContain('Demo connector with');
    input.tools.manifests = [connector];
    input.run.contextReplay = { invocationId: 'a2' };
    input.run.messages = [
      user,
      {
        id: 'a1',
        content: 'ok',
        role: 'assistant',
        metadata: { contextReplay: prior.metadata.contextReplaySnapshot },
      } as UIChatMessage,
      { ...user, id: 'u2', content: 'next' },
    ];
    const next = await runContextEngineering(input);
    expect(next.messages.map((m) => m.content)).toEqual([
      'Use gpt-4o.',
      user.content,
      'ok',
      'next',
    ]);
    expect(next.metadata.contextReplaySnapshot?.toolDefinitions).toEqual(
      prior.metadata.contextReplaySnapshot?.toolDefinitions,
    );
  });

  it('accepts legacy manual mode and no instructions', async () => {
    const input = snapshot({ enableAgentMode: false });
    input.agent.systemRole = '';
    const result = await runContextEngineering(input);
    expect(result.messages).toMatchObject([{ content: user.content, role: 'user' }]);
  });

  it.each(['identity', 'modelInfo', 'sentAt'] as const)('only opts into %s', async (key) => {
    const chatConfig = AgentChatConfigSchema.parse({ ...manual, manualPrompt: { [key]: true } });
    const { messages } = await runContextEngineering(snapshot(chatConfig));
    const text = JSON.stringify(messages);
    expect(text.includes('<agent_identity>')).toBe(key === 'identity');
    expect(text.includes('Current model:')).toBe(key === 'modelInfo');
    expect(text.includes('<sent_at')).toBe(key === 'sentAt');
    expect(text).not.toMatch(/SYSTEM CONTEXT|sent_from_device|example.org|runtime_configuration/);
  });

  it('keeps history and templates when switching from an old replay snapshot', async () => {
    const prior = await runContextEngineering(snapshot({ toolMode: 'agent' }));
    expect(JSON.stringify(prior.messages)).toContain('example.org');
    const input = snapshot();
    input.run.contextReplay = { invocationId: 'a2' };
    input.run.messages = [
      user,
      {
        id: 'a1',
        role: 'assistant',
        content: '{{username}}',
        metadata: { contextReplay: prior.metadata.contextReplaySnapshot },
      } as UIChatMessage,
      { ...user, id: 'u2', content: 'next' },
    ];
    input.agent.inputTemplate = '{{model}}: {{text}}';
    const { messages } = await runContextEngineering(input);
    expect(messages.map((m) => m.content)).toEqual([
      'Use gpt-4o.',
      'gpt-4o: Hello {{username}}',
      '{{username}}',
      'gpt-4o: next',
    ]);
  });

  it('expands variables only in a recorded skill selection, even when the user quotes the same block', async () => {
    const block = formatSelectedSkillsContext([
      { identifier: 'sample', name: 'sample', content: 'skill {{username}}' },
    ]);
    const input = snapshot();
    input.run.messages = [
      { ...user, content: `quoted ${block}` },
      {
        ...user,
        id: 'u2',
        content: `Hello {{username}}\n\n${block}`,
        metadata: { selectedSkillIds: ['sample'] },
      },
    ];
    const { messages } = await runContextEngineering(input);
    expect(messages[1].content).toContain('skill {{username}}');
    expect(messages[2].content).toContain('Hello {{username}}');
    expect(messages[2].content).toContain('skill Alice');
  });

  it('keeps explicitly supplied knowledge, selections and memory', async () => {
    const input = snapshot();
    input.agent.knowledge = {
      fileContents: [{ fileId: 'f', filename: 'test.txt', content: 'file-body' }],
    };
    input.world = {
      userMemory: {
        enabled: true,
        memories: { persona: { narrative: 'tea fan' }, contexts: [], preferences: [] },
      },
    };
    input.tools = {
      selectedSkills: [{ identifier: 's', name: 'My Skill', content: 'skill-body' }],
    };
    const text = JSON.stringify((await runContextEngineering(input)).messages);
    for (const part of ['file-body', 'tea fan', 'skill-body']) expect(text).toContain(part);
  });

  it('does not apply the manual policy to a custom agent with Agent sections off', async () => {
    const input = snapshot({ toolMode: 'custom', enableAgentMode: false });
    const text = JSON.stringify((await runContextEngineering(input)).messages);
    for (const part of [
      'agent_identity',
      'sent_from_device',
      'sent_at',
      'example.org',
      'runtime_configuration',
    ])
      expect(text).toContain(part);
  });

  it('advertises just the two read APIs and switches back without mutating the registry', async () => {
    const memory = (chatConfig: LobeAgentChatConfig) =>
      assembleManifestPool(
        { builtinTools: [{ identifier: MemoryManifest.identifier, manifest: MemoryManifest }] },
        { chatConfig },
      ).manifests[0];
    const readonly = memory(manual);
    expect(readonly.api.map((api) => api.name).sort()).toEqual([
      'queryTaxonomyOptions',
      'searchUserMemory',
    ]);
    expect(readonly.systemRole).toContain('read-only');
    const full = memory({ ...manual, memory: { toolPermission: 'read-write' } });
    expect(full).toBe(MemoryManifest);
    expect(full.api.length).toBeGreaterThan(2);
    expect(memory({ toolMode: 'agent' })).toBe(full);
    const withMemory = (m: typeof full) => ({ manifests: [m], enabledToolIds: [m.identifier] });
    const original = snapshot();
    original.tools = withMemory(full);
    const prior = await runContextEngineering(original);
    const input = snapshot();
    input.tools = withMemory(readonly);
    input.run.contextReplay = { invocationId: 'a2' };
    input.run.messages = [
      user,
      {
        id: 'a1',
        role: 'assistant',
        content: 'ok',
        metadata: { contextReplay: prior.metadata.contextReplaySnapshot },
      } as UIChatMessage,
      { ...user, id: 'u2' },
    ];
    const next = await runContextEngineering(input);
    const text = JSON.stringify(next.messages);
    expect(text).toContain('read-only');
    expect(text).not.toContain('addPreferenceMemory');
    input.run.contextReplay = {
      invocationId: 'a2',
      committedSnapshot: next.metadata.contextReplaySnapshot,
    };
    expect((await runContextEngineering(input)).messages).toEqual(next.messages);
    input.tools = undefined;
    input.run.contextReplay = { invocationId: 'a2' };
    const off = await runContextEngineering(input);
    expect(off.messages.map((m) => m.content)).toEqual([
      'Use gpt-4o.',
      user.content,
      'ok',
      user.content,
    ]);
    input.run.contextReplay.committedSnapshot = off.metadata.contextReplaySnapshot;
    expect((await runContextEngineering(input)).messages).toEqual(off.messages);
  });
});
