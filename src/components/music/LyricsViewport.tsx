import React, { useMemo } from 'react';
import { motion } from 'framer-motion';
import { Music2, Sparkles } from 'lucide-react';
import {
  estimateWordTimings,
  findActiveLyricIndex,
  type LyricLine,
  type LyricsStatus,
} from './lrclib';
import {
  resolveVoxelRoleColors,
  VOXEL_HARMONIES,
  VOXEL_STYLES,
  type VoxelColorHarmony,
  type VoxelVerseStyleId,
} from './voxelVerseThemes';
import type { DominantPalette } from './useDominantColors';
import { VoxelVerseStage } from './VoxelVerseStage';
import { useNightLabV2Store } from '@/stores/useNightLabV2Store';

export interface LyricsViewportProps {
  lines: LyricLine[];
  status: LyricsStatus;
  hasWordTiming: boolean;
  positionMs: number;
  offsetMs: number;
  onChangeOffsetMs: (next: number) => void;
  styleId: VoxelVerseStyleId;
  onChangeStyleId: (next: VoxelVerseStyleId) => void;
  harmony: VoxelColorHarmony;
  onChangeHarmony: (next: VoxelColorHarmony) => void;
  palette?: DominantPalette;
  artworkUrl?: string;
  trackTitle?: string;
  trackArtist?: string;
  settingsOpen: boolean;
  transparentBackdrop?: boolean;
  onSeekSecs?: (secs: number) => void;
}

export const LyricsViewport: React.FC<LyricsViewportProps> = ({
  lines,
  status,
  hasWordTiming,
  positionMs,
  offsetMs,
  onChangeOffsetMs,
  styleId,
  onChangeStyleId,
  harmony,
  onChangeHarmony,
  palette,
  artworkUrl,
  trackTitle,
  trackArtist,
  settingsOpen,
  transparentBackdrop = false,
}) => {
  const effectiveMs = Math.max(0, positionMs + offsetMs);
  const activeIdx = useMemo(() => findActiveLyricIndex(lines, effectiveMs), [lines, effectiveMs]);
  const colors = useMemo(() => resolveVoxelRoleColors(harmony, palette), [harmony, palette]);
  const v2Enabled = useNightLabV2Store((s) => s.enabled);
  const v2Voxel = useNightLabV2Store((s) => s.features.voxelVerseV2);
  const visibleStyles = useMemo(
    () =>
      v2Enabled && v2Voxel
        ? VOXEL_STYLES.filter((s) => s.id !== 'surge')
        : VOXEL_STYLES.filter((s) => !['starboy', 'prism', 'matrix'].includes(s.id)),
    [v2Enabled, v2Voxel],
  );
  const styleMeta = useMemo(
    () => visibleStyles.find((s) => s.id === styleId) ?? visibleStyles[0]!,
    [styleId, visibleStyles],
  );

  const effectiveIdx = activeIdx >= 0 ? activeIdx : 0;
  const wordTiming = useMemo(() => {
    if (lines.length === 0) {
      return { words: [], activeWordIndex: -1, wordProgress: 0, isExact: false };
    }
    if (activeIdx < 0) {
      const firstWords = lines[0]?.text.trim().split(/\s+/).filter(Boolean) ?? [];
      return { words: firstWords, activeWordIndex: 0, wordProgress: 0, isExact: false };
    }
    return estimateWordTimings(lines, activeIdx, effectiveMs);
  }, [lines, activeIdx, effectiveMs]);

  const renderStatusEmpty = () => {
    if (status === 'loading') {
      return (
        <div className="flex flex-col items-center gap-3 text-white/70">
          <div className="h-6 w-6 animate-spin rounded-full border-2 border-white/25 border-t-white" />
          <p className="text-sm font-medium tracking-wide">Sincronizzazione testo in corso…</p>
        </div>
      );
    }

    if (status === 'unavailable_mashup') {
      return (
        <div className="flex max-w-md flex-col items-center gap-3 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/10 border border-white/15">
            <Sparkles className="h-5 w-5 text-white/75" />
          </div>
          <p className="text-lg font-semibold text-white">Mashup / Mix rilevato</p>
          <p className="text-sm leading-relaxed text-white/60">
            Nessun testo sincronizzato compatibile con la durata di questa traccia.
            Evitiamo di mostrare versi fuori sincro.
          </p>
        </div>
      );
    }

    return (
      <div className="flex max-w-md flex-col items-center gap-3 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/10 border border-white/15">
          <Music2 className="h-5 w-5 text-white/70" />
        </div>
        <p className="text-lg font-semibold text-white">
          {trackTitle ? 'Testo sincronizzato non disponibile' : 'Avvia un brano per i testi'}
        </p>
        {trackTitle && (
          <p className="text-sm text-white/55">
            {trackTitle} {trackArtist ? `· ${trackArtist}` : ''}
          </p>
        )}
      </div>
    );
  };

  return (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden select-none">
      {/* Ambient Blurred Artwork Mesh Background (nascosto in split view per fusione continua) */}
      {!transparentBackdrop && artworkUrl && (
        <div
          className="pointer-events-none absolute inset-0 scale-125 opacity-45 blur-[90px] saturate-150 transition-all duration-1000"
          style={{
            backgroundImage: `url(${artworkUrl})`,
            backgroundSize: 'cover',
            backgroundPosition: 'center',
          }}
        />
      )}
      {!transparentBackdrop && (
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 50% 42%, rgba(8,10,16,0.28) 0%, rgba(6,8,14,0.82) 100%)',
          }}
        />
      )}

      {/* Popover Impostazioni VoxelVerse (12 stili fedeli + armonie + offset) */}
      {settingsOpen && (
        <motion.div
          initial={{ opacity: 0, y: 12, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 8, scale: 0.96 }}
          transition={{ type: 'spring', stiffness: 360, damping: 28 }}
          className="absolute bottom-24 z-30 w-[400px] max-w-[92vw] rounded-3xl border border-white/15 bg-black/78 p-4 text-white shadow-2xl backdrop-blur-2xl"
        >
          <div className="mb-3 flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-white/60">
              Stile VoxelVerse {hasWordTiming ? '· Word Sync' : '· Line Sync'}
            </span>
            <div className="flex items-center gap-1.5 text-xs tabular-nums">
              <button
                type="button"
                onClick={() => onChangeOffsetMs(offsetMs - 500)}
                className="rounded-lg bg-white/10 px-2 py-1 hover:bg-white/20"
              >
                -0.5s
              </button>
              <span className="min-w-[46px] text-center text-white/80">
                {(offsetMs / 1000).toFixed(1)}s
              </span>
              <button
                type="button"
                onClick={() => onChangeOffsetMs(offsetMs + 500)}
                className="rounded-lg bg-white/10 px-2 py-1 hover:bg-white/20"
              >
                +0.5s
              </button>
            </div>
          </div>

          <div className="mb-3 grid grid-cols-4 gap-1.5">
            {visibleStyles.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => onChangeStyleId(s.id)}
                className={`rounded-xl px-2 py-1.5 text-xs font-medium transition ${
                  styleId === s.id
                    ? 'bg-white text-black shadow-sm'
                    : 'bg-white/8 text-white/75 hover:bg-white/15'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap gap-1.5">
            {VOXEL_HARMONIES.map((h) => (
              <button
                key={h.id}
                type="button"
                onClick={() => onChangeHarmony(h.id)}
                className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                  harmony === h.id
                    ? 'bg-white/25 text-white ring-1 ring-white/50'
                    : 'bg-white/8 text-white/60 hover:bg-white/15'
                }`}
              >
                {h.label}
              </button>
            ))}
          </div>
        </motion.div>
      )}

      {/* Main VoxelVerse Kinetic Stage */}
      {lines.length === 0 ? (
        <div className="relative z-10 px-6">{renderStatusEmpty()}</div>
      ) : (
        <VoxelVerseStage
          styleId={styleId}
          fontFamily={styleMeta.fontFamily}
          colors={colors}
          words={wordTiming.words}
          activeWordIndex={wordTiming.activeWordIndex}
          lineKey={lines[effectiveIdx]?.id ?? 'line-0'}
          nextLineText={lines[effectiveIdx + 1]?.text}
        />
      )}
    </div>
  );
};
