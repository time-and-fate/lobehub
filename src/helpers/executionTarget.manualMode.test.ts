import type { LobeAgentAgencyConfig, LobeAgentChatConfig } from '@lobechat/types';
import { RequestTrigger } from '@lobechat/types';
import { describe, expect, it } from 'vitest';

import { resolveExecutionPlan, type ResolveExecutionPlanParams } from './executionTarget';

const NONE = { kind: 'none', target: 'none' } as const;
const ONLINE = ['desktop-1'];
const cfg = (over: Partial<LobeAgentAgencyConfig> = {}): LobeAgentAgencyConfig => ({ ...over });

const plan = (
  chatConfig: LobeAgentChatConfig | undefined,
  overrides: Partial<ResolveExecutionPlanParams> = {},
) =>
  resolveExecutionPlan({
    agencyConfig: undefined,
    chatConfig,
    clientExecutionAvailable: true,
    onlineDeviceIds: ONLINE,
    ...overrides,
  });

/** The two forms a manual agent's markers take: what the UI writes, and what an older row carries. */
const MANUAL_FORMS: [string, LobeAgentChatConfig][] = [
  ['both markers', { enableAgentMode: false, toolMode: 'chat' }],
  ['only the flag', { enableAgentMode: false }],
];

describe.each(MANUAL_FORMS)('execution plan of a manual agent (%s)', (_label, manual) => {
  it('is no environment, whatever target, default or request the run carries', () => {
    const situations: [string, Partial<ResolveExecutionPlanParams>][] = [
      ['no stored target, own device online', { soleOwnDeviceId: 'desktop-1' }],
      ['no stored target, sandbox available', { defaultSandboxAvailable: true }],
      ['stored auto', { agencyConfig: cfg({ executionTarget: 'auto' }) }],
      [
        'stored local on this desktop',
        { agencyConfig: cfg({ executionTarget: 'local' }), localDeviceId: 'desktop-1' },
      ],
      [
        'stored device binding',
        { agencyConfig: cfg({ boundDeviceId: 'desktop-1', executionTarget: 'device' }) },
      ],
      ['stored sandbox', { agencyConfig: cfg({ executionTarget: 'sandbox' }) }],
      ['stored none', { agencyConfig: cfg({ executionTarget: 'none' }) }],
      [
        'explicit request for a device',
        {
          agencyConfig: cfg({ executionTarget: 'auto' }),
          requestedDeviceId: 'desktop-1',
          sourceDeviceId: 'desktop-1',
        },
      ],
      [
        'bot trigger',
        { agencyConfig: cfg({ executionTarget: 'none' }), trigger: RequestTrigger.Bot },
      ],
      [
        'share visitor granted the sandbox fallback',
        { canUseDevice: false, sandboxFallback: true },
      ],
    ];

    for (const [name, overrides] of situations) {
      expect(plan(manual, overrides), name).toEqual(NONE);
    }
  });

  it('is no environment when no gateway and no sandbox are configured either', () => {
    expect(plan(manual, { onlineDeviceIds: [] })).toEqual(NONE);
    expect(plan(manual, { onlineDeviceIds: undefined })).toEqual(NONE);
    expect(
      plan(manual, {
        agencyConfig: cfg({ boundDeviceId: 'desktop-1', executionTarget: 'device' }),
        onlineDeviceIds: undefined,
      }),
    ).toEqual(NONE);
  });
});

describe('execution plan when the mode changes', () => {
  const stored = cfg({ boundDeviceId: 'desktop-1', executionTarget: 'device' });

  it('reaches the bound device again once the agent is switched to Agent mode', () => {
    expect(plan({ enableAgentMode: false }, { agencyConfig: stored })).toEqual(NONE);
    expect(plan({ enableAgentMode: true, toolMode: 'agent' }, { agencyConfig: stored })).toEqual({
      deviceId: 'desktop-1',
      kind: 'device',
      target: 'device',
    });
  });

  it('leaves Agent-mode plans as they were', () => {
    expect(
      plan({ enableAgentMode: true }, { agencyConfig: cfg({ executionTarget: 'auto' }) }),
    ).toEqual({ deviceId: 'desktop-1', kind: 'device', target: 'auto' });
    expect(plan(undefined, { agencyConfig: cfg({ executionTarget: 'sandbox' }) })).toEqual({
      kind: 'sandbox',
      target: 'sandbox',
    });
  });

  it('leaves the exact toolset of a focused builtin agent on its own contract', () => {
    // Builtin agents use `custom`, which is not manual mode: their plan follows
    // the target and the fixed contract as before.
    const builtin = { enableAgentMode: false, toolMode: 'custom' } as LobeAgentChatConfig;
    const fixedNone = cfg({ executionTarget: 'none', executionTargetSelectionPolicy: 'fixed' });

    expect(plan(builtin, { agencyConfig: fixedNone, trigger: RequestTrigger.Bot })).toEqual(NONE);
    expect(
      plan(builtin, {
        agencyConfig: cfg({ executionTarget: 'auto' }),
        soleOwnDeviceId: 'desktop-1',
      }),
    ).toEqual({ deviceId: 'desktop-1', kind: 'device', target: 'auto' });
  });

  it('keeps a heterogeneous agent on a runtime, whatever its mode markers say', () => {
    const hetero = cfg({
      executionTarget: 'device',
      heterogeneousProvider: { command: 'amp', type: 'amp' },
    });

    for (const chatConfig of [undefined, { enableAgentMode: false, toolMode: 'chat' as const }]) {
      expect(
        plan(chatConfig, { agencyConfig: hetero, isHetero: true, onlineDeviceIds: undefined }).kind,
      ).not.toBe('none');
    }
  });
});
