import React, { useEffect, useRef } from 'react';
import { findActiveLyricIndex, type KaraokeLayoutMode, type LyricLine } from './lrclib';

export interface SyncedLyricsProps {
  lyrics: LyricLine[];
  positionSecs: number;
  layoutMode: KaraokeLayoutMode;
  loading?: boolean;
  onSeek?: (seconds: number) => void;
}

export const SyncedLyrics: React.FC<SyncedLyricsProps> = ({
  lyrics,
  positionSecs,
  layoutMode,
  loading = false,
  onSeek,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const activeLineRef = useRef<HTMLButtonElement>(null);
  const activeIndex = findActiveLyricIndex(lyrics, positionSecs * 1000);

  useEffect(() => {
    if (layoutMode === 'split' && activeLineRef.current && containerRef.current) {
      const container = containerRef.current;
      const element = activeLineRef.current;
      const targetScroll =
        element.offsetTop - container.clientHeight / 2 + element.clientHeight / 2;
      container.scrollTo({
        top: Math.max(0, targetScroll),
        behavior: 'smooth',
      });
    }
  }, [activeIndex, layoutMode]);

  if (layoutMode === 'off' || layoutMode === 'zen') {
    return null;
  }

  if (loading) {
    return (
      <div className="ios27-card flex h-full min-h-[140px] items-center justify-center text-xs text-white/60">
        Ricerca testo sincronizzato LRCLIB...
      </div>
    );
  }

  if (lyrics.length === 0) {
    return (
      <div className="ios27-card flex h-full min-h-[140px] items-center justify-center text-xs tracking-wider uppercase text-white/45">
        Strumentale / Nessun testo LRC disponibile
      </div>
    );
  }

  if (layoutMode === 'center') {
    const current = activeIndex >= 0 ? lyrics[activeIndex] : lyrics[0];
    const next = activeIndex + 1 < lyrics.length ? lyrics[activeIndex + 1] : null;
    return (
      <div className="mx-auto flex max-w-2xl flex-col items-center gap-2 px-4 py-2 text-center select-none">
        {current && (
          <button
            type="button"
            onClick={() => onSeek?.(Math.floor(current.timeMs / 1000))}
            className="text-xl sm:text-2xl font-bold tracking-tight text-white hover:text-sky-200 transition-colors cursor-pointer"
          >
            {current.text}
          </button>
        )}
        {next && (
          <p className="ios27-ink-secondary text-sm sm:text-base font-medium">
            {next.text}
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="ios27-card h-[320px] w-full max-w-[380px] overflow-hidden p-0">
      <div
        ref={containerRef}
        className="h-full overflow-y-auto px-5 py-16 space-y-3 text-left"
        style={{
          maskImage: 'linear-gradient(to bottom, transparent 0%, black 16%, black 84%, transparent 100%)',
          WebkitMaskImage:
            'linear-gradient(to bottom, transparent 0%, black 16%, black 84%, transparent 100%)',
        }}
      >
        {lyrics.map((line, idx) => {
          const isActive = idx === activeIndex;
          return (
            <button
              key={line.id}
              type="button"
              ref={isActive ? activeLineRef : null}
              onClick={() => onSeek?.(Math.floor(line.timeMs / 1000))}
              className={`block w-full text-left font-semibold tracking-tight transition-all duration-300 cursor-pointer ${
                isActive
                  ? 'text-[19px] text-white scale-[1.01]'
                  : idx < activeIndex
                  ? 'text-[14px] text-white/30 hover:text-white/60'
                  : 'text-[15px] text-white/45 hover:text-white/75'
              }`}
            >
              {line.text}
            </button>
          );
        })}
      </div>
    </div>
  );
};

export default SyncedLyrics;
