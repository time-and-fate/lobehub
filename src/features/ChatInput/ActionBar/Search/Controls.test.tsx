import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useSearchAdvancedVisibility } from './Controls';

const model = vi.hoisted(() => ({ supportsToolUse: true }));

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock('../../hooks/useAgentId', () => ({ useAgentId: () => 'agent-1' }));
vi.mock('../../hooks/useEffectiveModel', () => ({
  useEffectiveModel: () => ({ model: 'model', provider: 'provider' }),
}));
vi.mock('../../hooks/useUpdateAgentConfig', () => ({
  useUpdateAgentConfig: () => ({ updateAgentChatConfig: vi.fn() }),
}));
vi.mock('@/hooks/usePermission', () => ({ usePermission: () => ({ allowed: true }) }));
vi.mock('@/store/agent', () => ({
  useAgentStore: (selector: (state: unknown) => unknown) => selector({}),
}));
vi.mock('@/store/agent/selectors', () => ({
  chatConfigByIdSelectors: { getSearchModeById: () => () => 'auto' },
}));
vi.mock('@/store/aiInfra', () => ({
  aiModelSelectors: { isModelSupportToolUse: () => () => model.supportsToolUse },
  useAiInfraStore: (selector: (state: unknown) => unknown) => selector({}),
}));

const renderVisibility = (searchEnabled?: boolean) =>
  renderHook(() => useSearchAdvancedVisibility({ searchEnabled })).result.current;

describe('useSearchAdvancedVisibility', () => {
  beforeEach(() => {
    model.supportsToolUse = true;
  });

  it('gives the web browsing row no setting for a model that can call tools: the row is a plain switch', () => {
    expect(renderVisibility(true)).toEqual({ hasControls: false, showFCSearchModel: false });
  });

  // The row's own settings are down to the helper model since the search a model
  // does on its own became a row of its own (self-use branch), and the helper
  // model is offered only while the web browsing tool is on.
  it('offers the helper model to a model that cannot call tools, only while the tool is on', () => {
    model.supportsToolUse = false;

    expect(renderVisibility(false)).toEqual({ hasControls: false, showFCSearchModel: false });
    expect(renderVisibility(true)).toEqual({ hasControls: true, showFCSearchModel: true });
  });
});
