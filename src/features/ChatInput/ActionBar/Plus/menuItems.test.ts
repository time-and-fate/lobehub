import { toast } from '@lobehub/ui';
import { fireEvent, render, renderHook, waitFor } from '@testing-library/react';
import type { ReactElement } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { type ActionDropdownMenuItems } from '../components/ActionDropdown';
import { useLauncherPlusMenuItems, useMainPlusMenuItems } from './index';

vi.mock('@/utils/client/switchLang', () => ({ switchLang: vi.fn() }));

vi.mock('react-i18next', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useTranslation: () => ({ t: (key: string) => key }),
}));

vi.mock('@/features/LibraryModal', () => ({ openAttachKnowledgeModal: vi.fn() }));
const uploadState = vi.hoisted(() => ({ audio: true, upload: vi.fn() }));
vi.mock('@/hooks/useMediaUploadAbility', () => ({
  useMediaUploadAbility: () => ({
    canUploadAudio: uploadState.audio,
    canUploadImage: true,
    canUploadVideo: true,
  }),
}));
const modelSupport = vi.hoisted(() => ({ toolUse: true }));
vi.mock('@/hooks/useModelSupportToolUse', () => ({
  useModelSupportToolUse: () => modelSupport.toolUse,
}));
vi.mock('@/store/agent', () => ({
  useAgentStore: (selector: (state: object) => unknown) =>
    selector({
      agentMap: { agt_home: { chatConfig: { disabledCredentialKeys: ['reports'] } } },
    }),
}));
const agentMode = vi.hoisted(() => ({ isAgentModeEnabled: true, isManualMode: false }));
vi.mock('@/store/agent/selectors', () => ({
  agentSelectors: {
    isAgentModeEnabled: () => agentMode.isAgentModeEnabled,
    isManualMode: () => agentMode.isManualMode,
  },
}));
vi.mock('@/store/serverConfig', () => ({
  featureFlagsSelectors: () => ({ enableKnowledgeBase: true }),
  useServerConfigStore: (selector: (state: object) => unknown) => selector({}),
}));

vi.mock('../../hooks/useAgentId', () => ({ useAgentId: () => 'agt_home' }));
vi.mock('../../hooks/useChatInputResourceAccess', () => ({
  useChatInputResourceAccess: () => ({ canConfigureResource: true }),
}));
vi.mock('../../hooks/useChatInputUpload', () => ({ useChatInputUpload: () => uploadState.upload }));
vi.mock('../../hooks/useEffectiveModel', () => ({
  useEffectiveModel: () => ({ model: 'model', provider: 'provider' }),
}));
vi.mock('../../hooks/useLargeFileLocalPath', () => ({
  useLargeFileLocalPath: () => (files: File[]) => files,
}));
const chatInputState = { editor: undefined, setShowTypoBar: vi.fn(), showTypoBar: false };
vi.mock('../../store', () => ({
  useChatInputStore: (selector: (state: typeof chatInputState) => unknown) =>
    selector(chatInputState),
}));
const vaultMenuItem = vi.hoisted(() => vi.fn(() => ({ key: 'vault', label: 'plus.vault.title' })));
vi.mock('./useVaultMenuItem', () => ({ useVaultMenuItem: vaultMenuItem }));
vi.mock('../Knowledge/useControls', () => ({
  useControls: () => ({ enabledCount: 0, footer: undefined, items: [] }),
}));

const rowKeys = (items: ActionDropdownMenuItems) =>
  items.flatMap((item) => (item && 'key' in item && item.type !== 'divider' ? [item.key] : []));

describe('Plus menu items', () => {
  it.each([false, true])('handles mixed picks with audio support = %s', async (audio) => {
    uploadState.audio = audio;
    uploadState.upload.mockClear();
    const warn = vi.spyOn(toast, 'warning').mockImplementation(() => undefined as never);
    const { result } = renderHook(() => useLauncherPlusMenuItems({ close: vi.fn() }));
    const item = result.current[0] as { label: ReactElement };
    const { container } = render(item.label);
    const mp3 = new File(['mp3'], 'test.mp3', { type: 'audio/mpeg' });
    const pdf = new File(['pdf'], 'file.pdf', { type: 'application/pdf' });
    fireEvent.change(container.querySelector('input[type=file]')!, {
      target: { files: [mp3, pdf] },
    });
    await waitFor(() =>
      expect(uploadState.upload).toHaveBeenCalledWith(audio ? [mp3, pdf] : [pdf], 'agt_home'),
    );
    expect(warn).toHaveBeenCalledTimes(audio ? 0 : 1);
    warn.mockRestore();
  });

  // ROOT CAUSE: Home mounted the conversation's `+`. Its Tools, Skills and
  // Advanced params rows only open the working sidebar, which Home does not
  // mount, so clicking them did nothing; its knowledge rows toggled the store's
  // active agent instead of the one selected on Home.
  it('offers a new-conversation composer only the rows that act on the message', () => {
    const { result } = renderHook(() => useLauncherPlusMenuItems({ close: vi.fn() }));

    expect(rowKeys(result.current)).toEqual(['upload-file-or-image', 'set-topic-goal', 'typo']);
  });

  it('keeps the conversation rows on a conversation composer', () => {
    const { result } = renderHook(() => useMainPlusMenuItems({ close: vi.fn() }));

    expect(vaultMenuItem).toHaveBeenCalledWith(expect.any(Function), ['reports']);
    expect(rowKeys(result.current)).toEqual([
      'attachments',
      'tools',
      'skills',
      'vault',
      'set-topic-goal',
      'typo',
      'params',
    ]);
  });

  // ROOT CAUSE: the Tools row was gated on Agent mode alone, so a manual-mode
  // agent had no way to reach the popover that lists — and switches — its tools.
  it('keeps the Tools row for a manual-mode agent and drops the vault row', () => {
    agentMode.isAgentModeEnabled = false;
    agentMode.isManualMode = true;

    const { result } = renderHook(() => useMainPlusMenuItems({ close: vi.fn() }));

    expect(rowKeys(result.current)).toEqual([
      'attachments',
      'tools',
      'skills',
      'set-topic-goal',
      'typo',
      'params',
    ]);
  });

  it('offers no Tools row outside both modes', () => {
    agentMode.isAgentModeEnabled = false;
    agentMode.isManualMode = false;

    const { result } = renderHook(() => useMainPlusMenuItems({ close: vi.fn() }));

    expect(rowKeys(result.current)).not.toContain('tools');
  });

  // The row opens the working sidebar's Tools tab, which in manual mode also
  // holds the mode switch and the tools the agent chose — so a model that
  // cannot call tools does not take the row away. Agent mode hides it there,
  // as before.
  it.each([
    ['manual', true, false],
    ['Agent', false, true],
  ] as const)(
    'treats the Tools row of %s mode for a model that cannot call tools',
    (_mode, isManualMode, isAgentModeEnabled) => {
      agentMode.isManualMode = isManualMode;
      agentMode.isAgentModeEnabled = isAgentModeEnabled;
      modelSupport.toolUse = false;

      const { result } = renderHook(() => useMainPlusMenuItems({ close: vi.fn() }));

      expect(rowKeys(result.current).includes('tools')).toBe(isManualMode);
    },
  );
});
