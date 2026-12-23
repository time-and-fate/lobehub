import { renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

import { useInstalledSkillsAndTools } from './useInstalledSkillsAndTools';

vi.mock('@/store/tool', () => ({
  useToolStore: () => ({
    builtinSkills: [{ identifier: 'skill' }],
    composioServers: [{ identifier: 'app' }],
    customConnectors: [
      { identifier: 'connected', isEnabled: true, tools: [{}] },
      { identifier: 'disabled', isEnabled: false, tools: [{}] },
    ],
    installedPlugins: [
      { identifier: 'plugin', runtimeType: 'mcp' },
      { identifier: 'lobe-web-browsing' },
      { identifier: 'lobe-agent' },
    ],
    lobehubSkillServers: [],
    marketAgentSkills: [],
    userAgentSkills: [],
  }),
}));

it('filters manual mentions to MCP and capability tools without changing slash choices', () => {
  const { result, rerender } = renderHook((manual: boolean) => useInstalledSkillsAndTools(manual), {
    initialProps: true,
  });
  expect(result.current.map((item) => item.type)).toEqual([
    'connected',
    'plugin',
    'lobe-web-browsing',
  ]);
  rerender(false);
  expect(result.current.map((item) => item.type)).toEqual([
    'skill',
    'connected',
    'plugin',
    'lobe-web-browsing',
    'lobe-agent',
    'app',
  ]);
});
