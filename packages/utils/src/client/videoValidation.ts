import { formatSize } from '../format';

const VIDEO_SIZE_LIMIT = 100 * 1024 * 1024; // 100MB in bytes

export interface VideoValidationResult {
  actualSize?: string;
  isValid: boolean;
  maxSize?: string;
}

export const validateVideoSize = (bytes: number) => ({
  actualSize: formatSize(bytes),
  isValid: bytes <= VIDEO_SIZE_LIMIT,
  maxSize: formatSize(VIDEO_SIZE_LIMIT),
});

export const validateVideoFileSize = (file: File): VideoValidationResult =>
  file.type.startsWith('video/') ? validateVideoSize(file.size) : { isValid: true };
