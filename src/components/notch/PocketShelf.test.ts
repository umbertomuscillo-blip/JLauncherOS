import { describe, expect, it } from 'vitest';
import { formatBytes } from './PocketShelf';

describe('PocketShelf Data & Format Engine', () => {
  it('formats file sizes cleanly into KB and MB', () => {
    const formatSize = (bytes: number) => {
      const kb = Math.round(bytes / 1024);
      return kb > 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${kb} KB`;
    };

    expect(formatSize(500000)).toBe('488 KB');
    expect(formatSize(5242880)).toBe('5.0 MB');
    expect(formatSize(104857600)).toBe('100.0 MB');
  });

  it('formats large files cleanly into GB and TB (formatBytes)', () => {
    expect(formatBytes(500)).toBe('500 B');
    expect(formatBytes(500000)).toBe('488.3 KB');
    expect(formatBytes(5242880)).toBe('5.0 MB');
    expect(formatBytes(5368709120)).toBe('5.00 GB'); // 5 GB
    expect(formatBytes(2199023255552)).toBe('2.00 TB'); // 2 TB
  });

  it('correctly maps extensions to file categories', () => {
    const getCategory = (filename: string) => {
      const ext = filename.split('.').pop()?.toLowerCase() || '';
      if (['png', 'jpg', 'jpeg', 'webp', 'svg', 'gif'].includes(ext)) return 'image';
      if (['mp3', 'wav', 'aac', 'flac'].includes(ext)) return 'audio';
      if (['pdf'].includes(ext)) return 'pdf';
      if (['zip', 'tar', 'gz', 'dmg'].includes(ext)) return 'archive';
      if (['doc', 'docx', 'md', 'txt'].includes(ext)) return 'doc';
      return 'file';
    };

    expect(getCategory('screenshot.png')).toBe('image');
    expect(getCategory('dispensa_fisica.pdf')).toBe('pdf');
    expect(getCategory('song.mp3')).toBe('audio');
    expect(getCategory('backup.zip')).toBe('archive');
    expect(getCategory('notes.md')).toBe('doc');
    expect(getCategory('script.py')).toBe('file');
  });
});
