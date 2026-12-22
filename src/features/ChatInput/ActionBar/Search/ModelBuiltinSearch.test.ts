import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useModelBuiltinSearchRow } from './ModelBuiltinSearch';

const model = vi.hoisted(() => ({
  checked: false,
  hasSearch: false,
  internal: false,
  providerInternal: false,
  providerSearch: false,
}));

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock('../../hooks/useAgentId', () => ({ useAgentId: () => 'agent-1' }));
vi.mock('../../hooks/useEffectiveModel', () => ({
  useEffectiveModel: () => ({ model: 'model', provider: 'provider' }),
}));
vi.mock('@/store/agent', () => ({
  useAgentStore: (selector: (state: unknown) => unknown) => selector({}),
}));
vi.mock('@/store/agent/selectors', () => ({
  chatConfigByIdSelectors: { getUseModelBuiltinSearchById: () => () => model.checked },
}));
vi.mock('@/store/aiInfra', () => ({
  aiModelSelectors: {
    isModelBuiltinSearchInternal: () => () => model.internal,
    isModelHasBuiltinSearchConfig: () => () => model.hasSearch,
  },
  aiProviderSelectors: {
    isProviderHasBuiltinSearchConfig: () => () => model.providerSearch,
    providerConfigById: () => () => ({
      settings: { searchMode: model.providerInternal ? 'internal' : undefined },
    }),
  },
  useAiInfraStore: (selector: (state: unknown) => unknown) => selector({}),
}));

const row = () => renderHook(() => useModelBuiltinSearchRow()).result.current;

describe('useModelBuiltinSearchRow', () => {
  beforeEach(() => {
    model.checked = false;
    model.hasSearch = false;
    model.internal = false;
    model.providerInternal = false;
    model.providerSearch = false;
  });

  // ROOT CAUSE (self-use branch): the model's own search had no row, so a model
  // that has one showed nothing but "Web browsing", and the two looked coupled.
  it('is not offered for a model and a provider without a search of their own', () => {
    expect(row()).toEqual({ enabled: false, locked: false, offered: false });
  });

  it.each([
    ['a model with a built-in search', () => (model.hasSearch = true)],
    ['a provider with a built-in search', () => (model.providerSearch = true)],
  ])('is offered and off for %s', (_case, arrange) => {
    arrange();

    expect(row()).toEqual({ enabled: false, locked: false, offered: true });
  });

  it('is on once the agent turns it on', () => {
    model.hasSearch = true;
    model.checked = true;

    expect(row()).toMatchObject({ enabled: true, offered: true });
  });

  it.each([
    ['a model', () => (model.internal = true)],
    ['a provider', () => (model.providerInternal = true)],
  ])('is on and locked for %s that searches on its own', (_case, arrange) => {
    arrange();

    expect(row()).toEqual({ enabled: true, locked: true, offered: true });
  });
});
