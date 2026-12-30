const SUPPORTED_CHAT_IMAGE_TYPES = new Set([
  'image/gif',
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
]);

const SUPPORTED_CHAT_IMAGE_EXTENSIONS = new Set(['gif', 'jpeg', 'jpg', 'png', 'webp']);

const VIDEO_EXTENSIONS = new Set(['avi', 'm4v', 'mkv', 'mov', 'mp4', 'mpeg', 'mpg', 'webm']);

const SUPPORTED_CHAT_DOCUMENT_EXTENSIONS = new Set([
  'bat',
  'bash',
  'c',
  'cfg',
  'conf',
  'cpp',
  'cs',
  'csv',
  'cts',
  'dart',
  'db',
  'diff',
  'doc',
  'docx',
  'env',
  'go',
  'gradle',
  'groovy',
  'h',
  'hpp',
  'htm',
  'html',
  'ini',
  'ipynb',
  'java',
  'js',
  'json',
  'json5',
  'jsonc',
  'jsx',
  'kt',
  'less',
  'log',
  'lua',
  'markdown',
  'md',
  'mdx',
  'mjs',
  'mts',
  'patch',
  'pdf',
  'php',
  'properties',
  'pptx',
  'ps1',
  'py',
  'rb',
  'rs',
  'scala',
  'scss',
  'sh',
  'sql',
  'svelte',
  'svg',
  'swift',
  'toml',
  'ts',
  'tsx',
  'txt',
  'v',
  'sv',
  'vue',
  'xls',
  'xlsx',
  'xml',
  'yaml',
  'yml',
]);

const SUPPORTED_CHAT_DOCUMENT_MIME_TYPES = new Set([
  'application/json',
  'application/pdf',
  'application/vnd.ms-excel',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/msword',
  'text/csv',
  'text/markdown',
  'text/plain',
]);

const getExtension = (filename: string) => filename.split('.').pop()?.toLowerCase() || '';

// Canonical audio mime for each supported extension. Audio containers like .m4a share the
// ISO-BMFF box layout with .mp4, so the browser often reports an empty mime and byte-sniffing
// (file-type) can report `video/mp4`. We trust the extension for these to keep them classified
// and rendered as audio.
const AUDIO_EXTENSION_MIME_TYPES: Record<string, string> = {
  aac: 'audio/aac',
  flac: 'audio/flac',
  m4a: 'audio/mp4',
  m4b: 'audio/mp4',
  mp3: 'audio/mpeg',
  oga: 'audio/ogg',
  ogg: 'audio/ogg',
  opus: 'audio/opus',
  wav: 'audio/wav',
  weba: 'audio/webm',
};

/**
 * Returns the canonical audio mime for a filename whose extension is a known audio container,
 * or `undefined` otherwise. Use this to backfill/override an empty or mis-detected mime so the
 * file is classified and rendered as audio. See lobehub/lobehub#15988.
 */
export const audioMimeFromExtension = (filename: string): string | undefined => {
  const ext = getExtension(filename);
  return Object.hasOwn(AUDIO_EXTENSION_MIME_TYPES, ext)
    ? AUDIO_EXTENSION_MIME_TYPES[ext]
    : undefined;
};

/** Classify before the picker, paste and drop handlers decide which files to keep.
 * Audio-only MP4 containers are frequently reported as video/mp4 by the browser. */
export const chatMediaKind = (file: File): 'audio' | 'image' | 'video' | undefined => {
  const type = file.type.toLowerCase();
  if (type.startsWith('audio/') || audioMimeFromExtension(file.name)) return 'audio';
  if (type.startsWith('image/')) return 'image';
  if (type.startsWith('video/')) return 'video';
  if (!type || type === 'application/octet-stream') {
    const extension = getExtension(file.name);
    if (SUPPORTED_CHAT_IMAGE_EXTENSIONS.has(extension)) return 'image';
    if (VIDEO_EXTENSIONS.has(extension)) return 'video';
  }
};

export const isSupportedChatUploadFile = (file: File) => {
  const fileType = file.type.toLowerCase();
  const extension = getExtension(file.name);

  if (fileType.startsWith('image/')) {
    return SUPPORTED_CHAT_IMAGE_TYPES.has(fileType);
  }

  if (chatMediaKind(file)) return true;

  if (extension) return SUPPORTED_CHAT_DOCUMENT_EXTENSIONS.has(extension);

  if (fileType.startsWith('text/')) return true;

  return SUPPORTED_CHAT_DOCUMENT_MIME_TYPES.has(fileType);
};

export const filterSupportedChatUploadFiles = (files: File[]) => {
  const supportedFiles: File[] = [];
  const unsupportedFiles: File[] = [];

  for (const file of files) {
    if (isSupportedChatUploadFile(file)) {
      supportedFiles.push(file);
    } else {
      unsupportedFiles.push(file);
    }
  }

  return { supportedFiles, unsupportedFiles };
};
