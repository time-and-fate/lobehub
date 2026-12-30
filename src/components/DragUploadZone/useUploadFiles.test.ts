import { describe, expect, it } from 'vitest';

import { partitionFilesByMediaAbility } from './useUploadFiles';

const file = (name: string, type: string): File => new File(['x'], name, { type });

const allAllowed = { canUploadAudio: true, canUploadImage: true, canUploadVideo: true };

describe('partitionFilesByMediaAbility', () => {
  it('accepts everything when the model can receive all media', () => {
    const files = [
      file('a.png', 'image/png'),
      file('b.mp4', 'video/mp4'),
      file('c.txt', 'text/plain'),
    ];
    const { accepted, rejected } = partitionFilesByMediaAbility(files, allAllowed);
    expect(accepted).toEqual(files);
    expect(rejected).toEqual([]);
  });

  it('rejects media the model cannot receive and keeps the rest', () => {
    const image = file('a.png', 'image/png');
    const audio = file('b.mp3', 'audio/mpeg');
    const doc = file('c.pdf', 'application/pdf');
    const { accepted, rejected } = partitionFilesByMediaAbility([image, audio, doc], {
      canUploadAudio: false,
      canUploadImage: false,
      canUploadVideo: true,
    });
    expect(accepted).toEqual([doc]);
    expect(rejected).toEqual([image, audio]);
  });

  it('checks empty MIME and misclassified audio containers before upload', () => {
    const files = [
      file('a.MP3', ''),
      file('b.m4a', 'video/mp4'),
      file('c.flac', 'application/octet-stream'),
    ];
    expect(
      partitionFilesByMediaAbility(files, { ...allAllowed, canUploadAudio: false }).rejected,
    ).toEqual(files);
    expect(
      partitionFilesByMediaAbility(files, { ...allAllowed, canUploadVideo: false }).accepted,
    ).toEqual(files);
  });

  it('applies the same 100 MiB video boundary even for empty MIME and keeps the other files', () => {
    const clip = file('test.mp4', '');
    const large = file('large.mp4', 'video/mp4');
    const audio = file('recording.m4a', 'video/mp4');
    const limit = 100 * 1024 * 1024;
    Object.defineProperty(clip, 'size', { value: limit });
    for (const item of [large, audio]) Object.defineProperty(item, 'size', { value: limit + 1 });
    const result = partitionFilesByMediaAbility([clip, large, audio], allAllowed);
    expect(result.accepted).toEqual([clip, audio]);
    expect(result.oversized.map(({ file }) => file)).toEqual([large]);
  });

  it('non-media files are never rejected', () => {
    const doc = file('c.md', 'text/markdown');
    const { accepted, rejected } = partitionFilesByMediaAbility([doc], {
      canUploadAudio: false,
      canUploadImage: false,
      canUploadVideo: false,
    });
    expect(accepted).toEqual([doc]);
    expect(rejected).toEqual([]);
  });
});
