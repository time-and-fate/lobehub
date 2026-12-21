import { describe, expect, it } from 'vitest';

import { resolveModelSearchDefaultSettings, resolveSearchDecision } from './utils';

describe('resolveSearchDecision', () => {
  it.each([
    {
      expected: { application: false, model: true },
      input: { modelSearchImpl: 'internal' as const, searchMode: 'off' as const },
      name: 'keeps the model search that cannot be turned off while web browsing is off',
    },
    {
      expected: { application: true, model: true },
      input: {
        modelSearchImpl: 'params' as const,
        searchMode: 'on' as const,
        useModelBuiltinSearch: true,
      },
      name: 'uses both routes when web browsing is on and the model search is selected',
    },
    {
      expected: { application: true, model: false },
      input: {
        modelSearchImpl: 'params' as const,
        searchMode: 'on' as const,
        useModelBuiltinSearch: false,
      },
      name: 'uses the web browsing tool alone when the model search is not selected',
    },
    {
      expected: { application: true, model: false },
      input: { searchMode: 'on' as const, useModelBuiltinSearch: true },
      name: 'leaves the model search off when the model has none to offer',
    },
    {
      expected: { application: true, model: true },
      input: { modelSearchImpl: 'internal' as const, searchMode: 'on' as const },
      name: 'always uses internal model search, beside the web browsing tool while it is on',
    },
    {
      expected: { application: true, model: true },
      input: { providerSearchMode: 'internal' as const, searchMode: 'on' as const },
      name: 'always uses internal provider search, beside the web browsing tool while it is on',
    },
    {
      expected: { application: false, model: true },
      input: {
        modelSearchImpl: 'tool' as const,
        searchMode: 'off' as const,
        useModelBuiltinSearch: true,
      },
      name: 'uses the model search alone when web browsing is off',
    },
    {
      expected: { application: false, model: false },
      input: { modelSearchImpl: 'params' as const, searchMode: 'off' as const },
      name: 'uses neither route when web browsing is off and the model search is not selected',
    },
    {
      expected: { application: false, model: false },
      input: { searchMode: 'off' as const },
      name: 'uses neither route when web browsing is off and nothing offers a search',
    },
  ])('$name', ({ expected, input }) => {
    const result = resolveSearchDecision(input);

    expect(result.useModelSearch).toBe(expected.model);
    expect(result.useApplicationBuiltinSearchTool).toBe(expected.application);
    expect(result.enabledSearch).toBe(input.searchMode !== 'off');
  });
});

describe('resolveModelSearchDefaultSettings', () => {
  it('keeps model-specific internal search defaults', () => {
    expect(resolveModelSearchDefaultSettings('openai', 'gpt-4o-search-preview')).toEqual({
      searchImpl: 'internal',
    });
  });

  it('falls back to params for unknown providers', () => {
    expect(resolveModelSearchDefaultSettings('custom-provider', 'remote-model')).toEqual({
      searchImpl: 'params',
    });
  });
});
