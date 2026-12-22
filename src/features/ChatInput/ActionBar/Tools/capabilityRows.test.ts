import { MemoryManifest } from '@lobechat/builtin-tool-memory';
import { WebBrowsingManifest } from '@lobechat/builtin-tool-web-browsing';
import type { TFunction } from 'i18next';
import type { ReactElement } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { MemoryCapabilityPanel } from '../Memory/Controls';
import { SearchAdvancedControls } from '../Search/Controls';
import { ModelBuiltinSearchNote } from '../Search/ModelBuiltinSearch';
import { buildCapabilityRows, type CapabilityRowInput } from './capabilityRows';
import { ModelBuiltinSearchRowId } from './capabilityTools';

// The settings a row carries under its menu are components of their own; the
// builder only hands them over, so stand-ins keep this test to the rows.
vi.mock('../Memory/Controls', () => ({ MemoryCapabilityPanel: () => null }));
vi.mock('../Search/Controls', () => ({ SearchAdvancedControls: () => null }));
vi.mock('../Search/ModelBuiltinSearch', () => ({ ModelBuiltinSearchNote: () => null }));

interface Row {
  canDisable: boolean;
  input: CapabilityRowInput;
  mode: 'auto' | 'disabled';
}

interface Flags {
  isMemoryEnabled?: boolean;
  isSearchEnabled?: boolean;
  modelSearch?: { enabled: boolean; locked: boolean; offered: boolean };
}

const OFF: { enabled: boolean; locked: boolean; offered: boolean } = {
  enabled: false,
  locked: false,
  offered: true,
};

/** The name of a row in place of its title, and the default value for its description. */
const t = ((key: string, options?: { defaultValue?: string }) =>
  key.endsWith('.title')
    ? key.replace('tools.builtins.', '')
    : (options?.defaultValue ?? '')) as unknown as TFunction<'setting'>;

const build = (flags: Flags = {}) => {
  const inputs: CapabilityRowInput[] = [];
  const rows = buildCapabilityRows<Row>({
    createManagedSkillItem: (input) => {
      inputs.push(input);
      return {
        canDisable: !input.supportedModes || input.supportedModes.includes('disabled'),
        input,
        mode: input.modeOverride,
      };
    },
    isMemoryEnabled: true,
    isSearchEnabled: false,
    modelSearch: OFF,
    t,
    ...flags,
  });

  return {
    inputs,
    modes: Object.fromEntries(rows.map((row) => [row.input.id, row.mode])),
    rows,
  };
};

describe('buildCapabilityRows', () => {
  // ROOT CAUSE (self-use branch): the search a model does on its own had no row.
  // It sat as a switch inside the web browsing row's settings, so the list showed
  // one "Web browsing" entry and the two searches read as a single switch.
  it('lists memory, web browsing and the search a model does on its own, each with its own switch', () => {
    const { modes, rows } = build();

    expect(rows.map((row) => row.input.id)).toEqual([
      MemoryManifest.identifier,
      WebBrowsingManifest.identifier,
      ModelBuiltinSearchRowId,
    ]);
    expect(modes).toEqual({
      [MemoryManifest.identifier]: 'auto',
      [ModelBuiltinSearchRowId]: 'disabled',
      [WebBrowsingManifest.identifier]: 'disabled',
    });
    expect(rows.every((row) => row.canDisable)).toBe(true);
  });

  it('switches the two searches independently of each other', () => {
    const { modes } = build({ modelSearch: { ...OFF, enabled: true } });
    expect(modes[WebBrowsingManifest.identifier]).toBe('disabled');
    expect(modes[ModelBuiltinSearchRowId]).toBe('auto');

    const { modes: other } = build({ isSearchEnabled: true });
    expect(other[WebBrowsingManifest.identifier]).toBe('auto');
    expect(other[ModelBuiltinSearchRowId]).toBe('disabled');
  });

  it('leaves the row out for a model without a search of its own', () => {
    const { rows } = build({ modelSearch: { ...OFF, offered: false } });

    expect(rows.map((row) => row.input.id)).toEqual([
      MemoryManifest.identifier,
      WebBrowsingManifest.identifier,
    ]);
  });

  it('keeps the row on with nothing to switch for a model that cannot stop searching', () => {
    const { rows } = build({ modelSearch: { enabled: true, locked: true, offered: true } });

    const row = rows.find((item) => item.input.id === ModelBuiltinSearchRowId);
    expect(row?.mode).toBe('auto');
    // No Enabled / Disabled entry in its menu: only the line that says why.
    expect(row?.input.supportedModes).toEqual([]);
    expect(row?.canDisable).toBe(false);
  });

  it('puts the settings of each capability under its own menu', () => {
    const { inputs } = build();

    expect(inputs.map((input) => (input.panelExtra as ReactElement).type)).toEqual([
      MemoryCapabilityPanel,
      SearchAdvancedControls,
      ModelBuiltinSearchNote,
    ]);
  });
});
