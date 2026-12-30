import { validateVideoSize } from '@lobechat/utils/client';
import { toast } from '@lobehub/ui';
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';

import { chatMediaKind } from '@/store/file/slices/chat/uploadGuard';

import { useMediaUploadAbility } from './useMediaUploadAbility';

type MediaFlags = ReturnType<typeof useMediaUploadAbility>;

export const partitionFilesByMediaAbility = (
  files: File[],
  { canUploadAudio, canUploadImage, canUploadVideo }: MediaFlags,
) => {
  const allowed = { audio: canUploadAudio, image: canUploadImage, video: canUploadVideo };
  const accepted: File[] = [];
  const rejected: File[] = [];
  const oversized: { file: File; actualSize: string; maxSize: string }[] = [];

  for (const file of files) {
    const kind = chatMediaKind(file);
    if (kind && !allowed[kind]) {
      rejected.push(file);
      continue;
    }
    if (kind === 'video') {
      const validation = validateVideoSize(file.size);
      if (!validation.isValid) {
        oversized.push({ file, actualSize: validation.actualSize, maxSize: validation.maxSize });
        continue;
      }
    }
    accepted.push(file);
  }
  return { accepted, oversized, rejected };
};

/** Keep valid files in mixed batches and tell the user why others were skipped. */
export const useMediaUploadFilter = (model: string, provider: string, agentId: string) => {
  const { t } = useTranslation('chat');
  const { canUploadAudio, canUploadImage, canUploadVideo } = useMediaUploadAbility(
    model,
    provider,
    agentId,
  );
  const filterFiles = useCallback(
    (files: File[]) => {
      const { accepted, rejected, oversized } = partitionFilesByMediaAbility(files, {
        canUploadAudio,
        canUploadImage,
        canUploadVideo,
      });
      if (rejected.length) {
        toast.warning(
          t('upload.validation.mediaNotSupported', {
            files: rejected.map((file) => file.name).join(', '),
          }),
        );
      }
      for (const { file, actualSize, maxSize } of oversized) {
        toast.error(
          file.name + ' — ' + t('upload.validation.videoSizeExceeded', { actualSize, maxSize }),
        );
      }
      return accepted;
    },
    [canUploadAudio, canUploadImage, canUploadVideo, t],
  );
  return { canUploadAudio, canUploadImage, canUploadVideo, filterFiles };
};
