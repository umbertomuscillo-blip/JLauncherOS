import { describe, expect, it } from 'vitest';
import {
  cleanTrackTitle,
  estimateWordTimings,
  findActiveLyricIndex,
  isMashupOrMedley,
  parseLrc,
  scoreLrclibCandidate,
} from './lrclib';

describe('lrclib parser & active lyric lookup', () => {
  it('cleans noisy mix and feature suffixes cleanly', () => {
    expect(cleanTrackTitle('Midnight City (feat. M83) - Radio Edit')).toBe('Midnight City');
    expect(cleanTrackTitle('Voyager (Original Mix)')).toBe('Voyager');
    expect(cleanTrackTitle('Kill Bill [Official Audio]')).toBe('Kill Bill');
  });

  it('parses [mm:ss.xx] and [mm:ss.xxx] lines sorted chronologically', () => {
    const raw = `
      [00:12.500] Waiting in a car
      [00:05.20] Waiting for a ride in the dark
      [00:25.00] The night city grows
    `;
    const parsed = parseLrc(raw);
    expect(parsed).toHaveLength(3);
    expect(parsed[0]?.timeMs).toBe(5200);
    expect(parsed[1]?.timeMs).toBe(12500);
    expect(parsed[2]?.timeMs).toBe(25000);

    expect(findActiveLyricIndex(parsed, 3000)).toBe(-1);
    expect(findActiveLyricIndex(parsed, 6000)).toBe(0);
    expect(findActiveLyricIndex(parsed, 12500)).toBe(1);
    expect(findActiveLyricIndex(parsed, 40000)).toBe(2);
  });

  it('detects mashups and medleys accurately', () => {
    expect(isMashupOrMedley('Starboy / Blinding Lights (Mashup)', 'DJ Mix')).toBe(true);
    expect(isMashupOrMedley('Summer Medley 2025', 'Various')).toBe(true);
    expect(isMashupOrMedley('Kill Bill', 'SZA')).toBe(false);
  });

  it('enforces Duration Guard (±5s) on LRCLIB search candidates', () => {
    const offDuration = scoreLrclibCandidate(
      { trackName: 'Kill Bill', artistName: 'SZA', duration: 190, syncedLyrics: '[00:01.00] hi' },
      'Kill Bill',
      'SZA',
      154,
    );
    expect(offDuration).toBe(-1);

    const exactDuration = scoreLrclibCandidate(
      { trackName: 'Kill Bill', artistName: 'SZA', duration: 154, syncedLyrics: '[00:01.00] hi' },
      'Kill Bill',
      'SZA',
      154,
    );
    expect(exactDuration).toBeGreaterThan(80);

    const transitionDuration = scoreLrclibCandidate(
      { trackName: 'Kill Bill', artistName: 'SZA', duration: 154, syncedLyrics: '[00:01.00] hi' },
      'Kill Bill',
      'SZA',
      138,
      true,
    );
    expect(transitionDuration).toBeGreaterThan(90);
  });

  it('parses Enhanced LRC <mm:ss.xx> word-level tags and resolves exact active word', () => {
    const raw = '[00:10.00] <00:10.00> Save <00:10.50> your <00:11.00> tears';
    const parsed = parseLrc(raw);
    expect(parsed).toHaveLength(1);
    expect(parsed[0]?.text).toBe('Save your tears');
    expect(parsed[0]?.words).toHaveLength(3);

    const state = estimateWordTimings(parsed, 0, 10_650);
    expect(state.isExact).toBe(true);
    expect(state.activeWordIndex).toBe(1);
    expect(state.words[state.activeWordIndex]).toBe('your');
  });
});
