import { describe, expect, it } from 'vitest';

import { isManualModeListIdentifier, resolveManualModeRules } from './manualModeRules';

const baseParams = {
  attachmentsEnabled: false,
  imageGenerationEnabled: false,
  knowledgeBaseEnabled: false,
  memoryEnabled: false,
  pinnedPluginIds: [] as string[],
  searchEnabled: false,
  videoGenerationEnabled: false,
};

describe('isManualModeListIdentifier', () => {
  it('admits every capability tool', () => {
    for (const identifier of [
      'lobe-attachments',
      'lobe-image-generation',
      'lobe-knowledge-base',
      'lobe-user-memory',
      'lobe-video-generation',
      'lobe-web-browsing',
    ]) {
      expect(isManualModeListIdentifier(identifier), identifier).toBe(true);
    }
  });

  it('rejects every other builtin tool', () => {
    for (const identifier of [
      'builtin-agent-mail',
      'builtin-artboard',
      'builtin-goal',
      'builtin-skills',
      'lobe-activator',
      'lobe-agent',
      'lobe-agent-documents',
      'lobe-browser',
      'lobe-calculator',
      'lobe-cloud-sandbox',
      'lobe-creds',
      'lobe-local-system',
      'lobe-remote-device',
      'lobe-skill-store',
      'lobe-task',
      'lobe-webhook',
    ]) {
      expect(isManualModeListIdentifier(identifier), identifier).toBe(false);
    }
  });

  it('leaves an identifier outside the builtin registry to the host', () => {
    expect(isManualModeListIdentifier('my-mcp')).toBe(true);
    expect(isManualModeListIdentifier('lobehub-skill-abc')).toBe(true);
  });
});

describe('resolveManualModeRules', () => {
  it('enables nothing when no gate is open', () => {
    expect(resolveManualModeRules(baseParams)).toEqual({
      'lobe-attachments': false,
      'lobe-knowledge-base': false,
      'lobe-user-memory': false,
      'lobe-web-browsing': false,
    });
  });

  it('enables each capability tool through its own gate', () => {
    expect(
      resolveManualModeRules({
        ...baseParams,
        attachmentsEnabled: true,
        knowledgeBaseEnabled: true,
        memoryEnabled: true,
        searchEnabled: true,
      }),
    ).toEqual({
      'lobe-attachments': true,
      'lobe-knowledge-base': true,
      'lobe-user-memory': true,
      'lobe-web-browsing': true,
    });
  });

  it('takes an unset fact as closed', () => {
    const rules = resolveManualModeRules({
      ...baseParams,
      attachmentsEnabled: undefined,
      knowledgeBaseEnabled: undefined,
      memoryEnabled: undefined,
    });

    expect(Object.values(rules).every((enabled) => enabled === false)).toBe(true);
  });

  it('enables what the list may contribute and drops the rest of it', () => {
    const rules = resolveManualModeRules({
      ...baseParams,
      pinnedPluginIds: ['my-mcp', 'lobe-local-system', 'lobe-activator'],
    });

    // The two builtin tools that are not capability tools get no rule at all,
    // so nothing can enable them.
    expect(rules).not.toHaveProperty('lobe-local-system');
    expect(rules).not.toHaveProperty('lobe-activator');
    expect(Object.keys(rules).filter((id) => rules[id])).toEqual(['my-mcp']);
  });

  it('offers image and video generation only while they are on the list', () => {
    const gated = resolveManualModeRules({
      ...baseParams,
      imageGenerationEnabled: true,
      pinnedPluginIds: ['lobe-image-generation'],
      videoGenerationEnabled: true,
    });
    expect(gated['lobe-image-generation']).toBe(true);
    // Not on the list: no rule at all, so it is never enabled.
    expect(gated).not.toHaveProperty('lobe-video-generation');

    const modelRefused = resolveManualModeRules({
      ...baseParams,
      imageGenerationEnabled: false,
      pinnedPluginIds: ['lobe-image-generation'],
    });
    expect(modelRefused['lobe-image-generation']).toBe(false);
  });

  it('lets the capability gates decide over the list', () => {
    // A stored entry for a capability tool does not bypass the gate…
    expect(
      resolveManualModeRules({ ...baseParams, pinnedPluginIds: ['lobe-web-browsing'] })[
        'lobe-web-browsing'
      ],
    ).toBe(false);
    // …and the gate works without an entry.
    expect(
      resolveManualModeRules({ ...baseParams, searchEnabled: true })['lobe-web-browsing'],
    ).toBe(true);
  });
});
