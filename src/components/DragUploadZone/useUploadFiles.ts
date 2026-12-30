import { useCallback } from 'react';

import { useMediaUploadFilter } from '@/hooks/useMediaUploadFilter';
import { usePermission } from '@/hooks/usePermission';
import { useFileStore } from '@/store/file';

interface UseUploadFilesOptions {
  /** The conversation's agent id. Decides whether the chat-only file-type whitelist applies. */
  agentId: string;
  /**
   * The composer the files land in (its `contextSelectionKey`). Without one
   * there is no attachment list to show them, so nothing is uploaded.
   */
  contextKey?: string;
  model?: string;
  provider?: string;
}

export { partitionFilesByMediaAbility } from '@/hooks/useMediaUploadFilter';

export const useUploadFiles = (options: UseUploadFilesOptions) => {
  const { agentId, contextKey, model = '', provider = '' } = options;
  const { filterFiles, ...abilities } = useMediaUploadFilter(model, provider, agentId);
  const uploadFiles = useFileStore((s) => s.uploadChatFiles);
  const { allowed: canUpload } = usePermission('create_content');

  const handleUploadFiles = useCallback(
    async (files: File[]) => {
      if (!canUpload || !contextKey) return;

      const accepted = filterFiles(files);
      if (accepted.length > 0) {
        uploadFiles(contextKey, accepted, agentId);
      }
    },
    [agentId, canUpload, contextKey, filterFiles, uploadFiles],
  );

  return { ...abilities, handleUploadFiles };
};
