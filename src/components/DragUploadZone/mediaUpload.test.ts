import type { IEditor } from '@lobehub/editor';
import { toast } from '@lobehub/ui';
import { renderHook } from '@testing-library/react';
import type { DragEvent } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useEffectiveConversationModelConfig } from '@/features/Conversation/store/utils/effectiveModel';
import { useAgentStore } from '@/store/agent';
import { useChatStore } from '@/store/chat';
import { useFileStore } from '@/store/file';

import { useLocalDragUpload } from './useLocalDragUpload';
import { usePasteFile } from './usePasteFile';
import { useUploadFiles } from './useUploadFiles';

vi.mock('@/hooks/usePermission', () => ({ usePermission: () => ({ allowed: true }) }));
vi.mock('@/hooks/useMediaUploadAbility', () => ({
  useMediaUploadAbility: (model: string, provider: string) => ({
    canUploadAudio: model === 'gemini' && provider === 'google',
    canUploadImage: true,
    canUploadVideo: true,
  }),
}));

const agents = useAgentStore.getState();
const chats = useChatStore.getState();
afterEach(() => {
  vi.restoreAllMocks();
  useAgentStore.setState(agents, true);
  useChatStore.setState(chats, true);
});

describe('attachment entry points', () => {
  it.each(['drop', 'paste'])(
    'checks %s against the topic model and keeps the valid part of the batch',
    async (path) => {
      useAgentStore.setState({ agentMap: { a: { model: 'other', provider: 'other' } } } as any);
      useChatStore.setState({
        topicDetailMap: { t: { id: 't', model: 'gemini', provider: 'google' } },
      } as any);
      const upload = vi
        .spyOn(useFileStore.getState(), 'uploadChatFiles')
        .mockResolvedValue(undefined);
      const error = vi.spyOn(toast, 'error').mockImplementation(() => undefined as never);
      const editor = { on: vi.fn(), off: vi.fn() };
      const { result } = renderHook(() => {
        const context = { agentId: 'a', topicId: 't' };
        const { handleUploadFiles } = useUploadFiles({
          ...useEffectiveConversationModelConfig(context),
          agentId: 'a',
          contextKey: 'thread',
        });
        usePasteFile(editor as unknown as IEditor, handleUploadFiles);
        return useLocalDragUpload({ onUploadFiles: handleUploadFiles }).getContainerProps();
      });
      const audio = new File(['audio'], 'recording.mp3', { type: 'audio/mpeg' });
      const videos = [-1, 0, 1].map((delta) => {
        const file = new File([], 'clip' + delta + '.mp4', { type: 'video/mp4' });
        Object.defineProperty(file, 'size', { value: 100 * 1024 * 1024 + delta });
        return file;
      });
      const transfer = {
        items: [audio, ...videos].map((file) => ({ kind: 'file', getAsFile: () => file })),
        types: ['Files'],
      };
      if (path === 'drop') {
        await result.current.onDrop({
          dataTransfer: transfer,
          preventDefault: vi.fn(),
        } as unknown as DragEvent);
      } else {
        const paste = editor.on.mock.calls.find(([name]) => name === 'onPaste')![1];
        await paste({ clipboardData: transfer });
      }
      expect(upload).toHaveBeenCalledWith('thread', [audio, videos[0], videos[1]], 'a');
      expect(error).toHaveBeenCalledWith(expect.stringContaining('clip1.mp4'));
    },
  );
});
