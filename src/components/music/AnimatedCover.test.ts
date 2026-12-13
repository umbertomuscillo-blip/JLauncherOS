import { describe, expect, it, vi } from 'vitest';
import { buildArtworkCacheKey } from '@/hooks/useAnimatedArtwork';
import { releaseVideoElement } from './AnimatedCover';

describe('AnimatedCover & useAnimatedArtwork helpers', () => {
  it('builds stable album-level cache keys when album is present', () => {
    expect(buildArtworkCacheKey(' The Weeknd ', ' After Hours ', 'Blinding Lights')).toBe(
      'the weeknd::after hours',
    );
    expect(buildArtworkCacheKey('The Weeknd', 'After Hours', 'Save Your Tears')).toBe(
      'the weeknd::after hours',
    );
  });

  it('falls back to track-level key when album is missing', () => {
    expect(buildArtworkCacheKey('Daft Punk', '', 'Instant Crush')).toBe(
      'daft punk::track::instant crush',
    );
    expect(buildArtworkCacheKey('', '', '')).toBeNull();
  });

  it('releases video element buffers cleanly without throwing', () => {
    const pause = vi.fn();
    const removeAttribute = vi.fn();
    const load = vi.fn();
    const fakeVideo = { pause, removeAttribute, load } as unknown as HTMLVideoElement;

    releaseVideoElement(fakeVideo);

    expect(pause).toHaveBeenCalledTimes(1);
    expect(removeAttribute).toHaveBeenCalledWith('src');
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('handles null video element safely', () => {
    expect(() => releaseVideoElement(null)).not.toThrow();
  });
});
