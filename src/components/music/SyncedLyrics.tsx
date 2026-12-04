import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Minus, Plus } from 'lucide-react';
import {
  estimateWordTimings,
  findActiveLyricIndex,
  type KaraokeLayoutMode,
  type LyricLine,
} from './lrclib';
import type { DominantPalette } from './useDominantColors';
import {
  resolveVoxelRoleColors,
  VOXEL_HARMONIES,
  VOXEL_STYLES,
  type VoxelColorHarmony,
  type VoxelVerseStyleId,
} from './voxelVerseThemes';

export interface SyncedLyricsProps {
  lyrics: LyricLine[];
  positionSecs: number;
  layoutMode: KaraokeLayoutMode;
  loading?: boolean;
  palette?: DominantPalette;
  onSeek?: (seconds: number) => void;
}

export const SyncedLyrics: React.FC<SyncedLyricsProps> = ({
  lyrics,
  positionSecs,
  layoutMode,
  loading = false,
  palette,
  onSeek,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const activeLineRef = useRef<HTMLButtonElement>(null);

  const [styleId, setStyleId] = useState<VoxelVerseStyleId>(() => {
    try {
      const saved = localStorage.getItem('jlauncheros_voxel_style_v1') as VoxelVerseStyleId | null;
      if (saved && VOXEL_STYLES.some((s) => s.id === saved)) return saved;
    } catch {
      // ignore storage error
    }
    return 'visual';
  });

  const [harmony, setHarmony] = useState<VoxelColorHarmony>(() => {
    try {
      const saved = localStorage.getItem('jlauncheros_voxel_harmony_v1') as VoxelColorHarmony | null;
      if (saved && VOXEL_HARMONIES.some((h) => h.id === saved)) return saved;
    } catch {
      // ignore storage error
    }
    return 'source_match';
  });

  const [delayMs, setDelayMs] = useState<number>(0);

  const effectivePosMs = Math.max(0, positionSecs * 1000 + delayMs);
  const activeIndex = findActiveLyricIndex(lyrics, effectivePosMs);

  const styleMeta = useMemo(
    () => VOXEL_STYLES.find((s) => s.id === styleId) ?? VOXEL_STYLES[0]!,
    [styleId],
  );
  const roleColors = useMemo(
    () => resolveVoxelRoleColors(harmony, palette),
    [harmony, palette],
  );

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

  const handleSelectStyle = (id: VoxelVerseStyleId) => {
    setStyleId(id);
    try {
      localStorage.setItem('jlauncheros_voxel_style_v1', id);
    } catch {
      // ignore
    }
  };

  const handleSelectHarmony = (h: VoxelColorHarmony) => {
    setHarmony(h);
    try {
      localStorage.setItem('jlauncheros_voxel_harmony_v1', h);
    } catch {
      // ignore
    }
  };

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

  const renderVoxelControls = () => (
    <div
      onClick={(e) => e.stopPropagation()}
      className="flex flex-wrap items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-2xl bg-black/35 border border-white/12 backdrop-blur-xl text-[10px]"
    >
      {/* 8 Stili VoxelVerse */}
      <div className="flex items-center gap-1 flex-wrap">
        {VOXEL_STYLES.map((st) => (
          <button
            key={st.id}
            type="button"
            onClick={() => handleSelectStyle(st.id)}
            className={`px-2 py-0.5 rounded-full font-semibold transition-all cursor-pointer ${
              styleId === st.id
                ? 'bg-white text-black shadow-sm'
                : 'text-white/60 hover:text-white hover:bg-white/10'
            }`}
            title={`${st.family} · ${st.label}`}
          >
            {st.label}
          </button>
        ))}
      </div>

      {/* Armonie cromatiche + Lyric Delay */}
      <div className="flex items-center gap-1.5 flex-wrap">
        <div className="flex items-center gap-0.5 bg-white/[0.06] rounded-full p-0.5 border border-white/10">
          {VOXEL_HARMONIES.slice(0, 6).map((h) => (
            <button
              key={h.id}
              type="button"
              onClick={() => handleSelectHarmony(h.id)}
              className={`px-1.5 py-0.5 rounded-full text-[9.5px] font-medium transition-all cursor-pointer ${
                harmony === h.id ? 'bg-white/25 text-white font-bold' : 'text-white/55 hover:text-white'
              }`}
              title={`Armonia ${h.label}`}
            >
              {h.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-white/[0.06] border border-white/10 font-mono text-[9.5px] text-white/75 tabular-nums">
          <button
            type="button"
            onClick={() => setDelayMs((d) => Math.max(-5000, d - 500))}
            className="hover:text-white cursor-pointer"
            title="Anticipa testo (-0.5s)"
          >
            <Minus size={10} />
          </button>
          <span>{delayMs >= 0 ? `+${(delayMs / 1000).toFixed(1)}s` : `${(delayMs / 1000).toFixed(1)}s`}</span>
          <button
            type="button"
            onClick={() => setDelayMs((d) => Math.min(5000, d + 500))}
            className="hover:text-white cursor-pointer"
            title="Ritarda testo (+0.5s)"
          >
            <Plus size={10} />
          </button>
        </div>
      </div>
    </div>
  );

  const renderAnimatedWords = (lineIdx: number, isLarge: boolean) => {
    const { words, activeWordIndex } = estimateWordTimings(lyrics, lineIdx, effectivePosMs);
    return (
      <span
        style={{
          fontFamily: styleMeta.fontFamily,
          textTransform: styleMeta.uppercase ? 'uppercase' : undefined,
        }}
        className={`inline-flex flex-wrap items-baseline gap-x-[0.34em] gap-y-1 ${
          isLarge ? 'justify-center' : 'justify-start'
        }`}
      >
        {words.map((word, wIdx) => {
          const isWordActive = wIdx === activeWordIndex;
          const isPastWord = wIdx < activeWordIndex;

          const baseSizeClass = isLarge
            ? styleId === 'fable'
              ? 'text-3xl sm:text-4xl italic font-semibold'
              : 'text-2xl sm:text-4xl font-black tracking-tight'
            : styleId === 'fable'
              ? 'text-[19px] italic font-semibold'
              : 'text-[19px] font-extrabold tracking-tight';

          if (styleId === 'portal' && isWordActive) {
            return (
              <motion.span
                key={`${lineIdx}-${wIdx}`}
                initial={{ scale: 0.9, y: 2 }}
                animate={{ scale: 1.04, y: 0 }}
                transition={{ type: 'spring', stiffness: 420, damping: 24 }}
                style={{
                  backgroundColor: roleColors.highlight,
                  color: roleColors.inkOnHighlight,
                }}
                className={`${baseSizeClass} inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full shadow-lg`}
              >
                <span>{word}</span>
                <span className="text-[0.65em] opacity-80">↗</span>
              </motion.span>
            );
          }

          if (styleId === 'halo' && isWordActive) {
            return (
              <motion.span
                key={`${lineIdx}-${wIdx}`}
                initial={{ scale: 0.94 }}
                animate={{ scale: 1.06 }}
                transition={{ type: 'spring', stiffness: 360, damping: 22 }}
                style={{
                  color: roleColors.text,
                  boxShadow: `0 0 0 2px ${roleColors.highlight}, 0 0 22px ${roleColors.highlight}88`,
                }}
                className={`${baseSizeClass} px-2 py-0.5 rounded-2xl`}
              >
                {word}
              </motion.span>
            );
          }

          if (styleId === 'echo' && isWordActive) {
            return (
              <motion.span
                key={`${lineIdx}-${wIdx}`}
                initial={{ x: -6, opacity: 0.7 }}
                animate={{ x: 0, opacity: 1 }}
                transition={{ type: 'spring', stiffness: 380, damping: 24 }}
                style={{
                  color: roleColors.text,
                  textShadow: `-6px 0 14px ${roleColors.highlight}aa, 0 0 22px ${roleColors.highlight}66`,
                }}
                className={`${baseSizeClass}`}
              >
                {word}
              </motion.span>
            );
          }

          if (styleId === 'surge' && isWordActive) {
            return (
              <motion.span
                key={`${lineIdx}-${wIdx}`}
                initial={{ y: 4, scale: 0.96 }}
                animate={{ y: -2, scale: 1.06 }}
                transition={{ type: 'spring', stiffness: 400, damping: 22 }}
                style={{
                  color: roleColors.text,
                  borderBottom: `3px solid ${roleColors.highlight}`,
                  textShadow: `0 0 18px ${roleColors.highlight}77`,
                }}
                className={`${baseSizeClass} pb-0.5`}
              >
                {word}
              </motion.span>
            );
          }

          return (
            <motion.span
              key={`${lineIdx}-${wIdx}`}
              animate={{
                scale: isWordActive ? (styleId === 'orbit' ? 1.08 : 1.04) : 1,
                opacity: isWordActive ? 1 : isPastWord ? 0.85 : 0.65,
              }}
              transition={{ duration: 0.16 }}
              style={{
                color: isWordActive
                  ? roleColors.text
                  : isPastWord
                    ? roleColors.highlight
                    : roleColors.supporting,
                textShadow: isWordActive ? `0 0 18px ${roleColors.highlight}55` : undefined,
                filter: styleId === 'echo' && !isWordActive ? 'blur(0.4px)' : undefined,
              }}
              className={baseSizeClass}
            >
              {word}
            </motion.span>
          );
        })}
      </span>
    );
  };

  if (layoutMode === 'center') {
    const safeIdx = activeIndex >= 0 ? activeIndex : 0;
    const current = lyrics[safeIdx];
    const prev = safeIdx > 0 ? lyrics[safeIdx - 1] : null;
    const next = safeIdx + 1 < lyrics.length ? lyrics[safeIdx + 1] : null;

    return (
      <div className="mx-auto flex max-w-3xl flex-col items-center gap-3 px-4 py-2 text-center select-none">
        {renderVoxelControls()}

        <div className="flex flex-col items-center gap-2 py-2">
          {prev && (
            <p
              style={{ fontFamily: styleMeta.fontFamily, color: roleColors.supporting }}
              className="text-xs sm:text-sm font-medium opacity-55 transition-opacity"
            >
              {prev.text}
            </p>
          )}
          {current && (
            <button
              type="button"
              onClick={() => onSeek?.(Math.floor(current.timeMs / 1000))}
              className="cursor-pointer transition-transform hover:scale-[1.01]"
            >
              {renderAnimatedWords(safeIdx, true)}
            </button>
          )}
          {next && (
            <p
              style={{ fontFamily: styleMeta.fontFamily, color: roleColors.supporting }}
              className="text-sm sm:text-base font-medium opacity-75 transition-opacity"
            >
              {next.text}
            </p>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2 w-full max-w-[430px]">
      {renderVoxelControls()}
      <div className="ios27-card h-[300px] w-full overflow-hidden p-0">
        <div
          ref={containerRef}
          className="h-full overflow-y-auto px-5 py-16 space-y-3 text-left [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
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
                style={{
                  fontFamily: styleMeta.fontFamily,
                  color: isActive ? roleColors.text : roleColors.supporting,
                }}
                className={`block w-full text-left tracking-tight transition-all duration-300 cursor-pointer ${
                  isActive ? 'scale-[1.01]' : 'text-[14.5px] font-medium hover:text-white/85'
                }`}
              >
                {isActive ? renderAnimatedWords(idx, false) : line.text}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default SyncedLyrics;
