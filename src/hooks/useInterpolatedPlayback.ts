import { useEffect, useState } from 'react';

export function formatPlaybackTime(secs: number): string {
  if (!Number.isFinite(secs) || secs <= 0) return '0:00';
  const total = Math.floor(secs);
  const mins = Math.floor(total / 60);
  const rem = total % 60;
  return `${mins}:${rem.toString().padStart(2, '0')}`;
}

export function formatRemainingTime(positionSecs: number, durationSecs: number): string {
  if (!Number.isFinite(durationSecs) || durationSecs <= 0) return '-0:00';
  const remaining = Math.max(0, Math.ceil(durationSecs - Math.max(0, positionSecs)));
  const mins = Math.floor(remaining / 60);
  const rem = remaining % 60;
  return `-${mins}:${rem.toString().padStart(2, '0')}`;
}

export interface InterpolatedPlaybackOptions {
  basePositionSecs: number;
  durationSecs: number;
  isPlaying: boolean;
  syncedAtClientMs: number;
  /** Throttle opzionale in ms (es. 250ms per widget su griglia, 0ms per 120 FPS nel player/lyrics). */
  intervalMs?: number;
}

export interface InterpolatedPlaybackState {
  positionSecs: number;
  positionMs: number;
  progress: number;
  elapsedText: string;
  remainingText: string;
  durationText: string;
}

/**
 * Calcola la posizione di riproduzione continua a 120 FPS tra gli eventi push di Rust,
 * evitando scatti della progress bar e dei testi sincronizzati.
 */
export function useInterpolatedPlayback({
  basePositionSecs,
  durationSecs,
  isPlaying,
  syncedAtClientMs,
  intervalMs = 0,
}: InterpolatedPlaybackOptions): InterpolatedPlaybackState {
  const computePosition = () => {
    const safeBase = Math.max(0, Number.isFinite(basePositionSecs) ? basePositionSecs : 0);
    if (!isPlaying) {
      return durationSecs > 0 ? Math.min(safeBase, durationSecs) : safeBase;
    }
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const deltaSecs = Math.max(0, (now - syncedAtClientMs) / 1000);
    const raw = safeBase + deltaSecs;
    return durationSecs > 0 ? Math.min(raw, durationSecs) : raw;
  };

  const [positionSecs, setPositionSecs] = useState<number>(computePosition);

  useEffect(() => {
    setPositionSecs(computePosition());
    if (!isPlaying) return;

    let rafId = 0;
    let lastEmit = 0;

    const tick = (ts: number) => {
      if (intervalMs <= 0 || ts - lastEmit >= intervalMs) {
        lastEmit = ts;
        setPositionSecs(computePosition());
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [basePositionSecs, durationSecs, isPlaying, syncedAtClientMs, intervalMs]);

  const safeDuration = Math.max(0, Number.isFinite(durationSecs) ? durationSecs : 0);
  const progress = safeDuration > 0 ? Math.min(1, Math.max(0, positionSecs / safeDuration)) : 0;

  return {
    positionSecs,
    positionMs: Math.round(positionSecs * 1000),
    progress,
    elapsedText: formatPlaybackTime(positionSecs),
    remainingText: formatRemainingTime(positionSecs, safeDuration),
    durationText: formatPlaybackTime(safeDuration),
  };
}
