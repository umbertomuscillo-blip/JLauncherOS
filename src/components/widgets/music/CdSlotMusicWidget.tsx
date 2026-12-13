import { type FC } from 'react';
import { Play, Pause, SkipBack, SkipForward, Disc3 } from 'lucide-react';
import type { MediaTrackInfo, WidgetSize } from '~types';
import { useVisibilityPause } from '@/context/VisibilityPauseContext';
import { useSystemMediaStore } from '@/stores/useSystemMediaStore';
import { useInterpolatedPlayback } from '@/hooks/useInterpolatedPlayback';
import { useAnimatedArtwork } from '@/hooks/useAnimatedArtwork';
import { AnimatedCover } from '@/components/music/AnimatedCover';

interface CdSlotMusicWidgetProps {
  track: MediaTrackInfo | null;
  isPlaying: boolean;
  size?: WidgetSize;
  onPlayPause: () => void;
  onNext: () => void;
  onPrevious: () => void;
}

export const CdSlotMusicWidget: FC<CdSlotMusicWidgetProps> = ({
  track,
  isPlaying,
  size = '2x2',
  onPlayPause,
  onNext,
  onPrevious,
}) => {
  const { isAnimationPaused } = useVisibilityPause();
  const syncedAtClientMs = useSystemMediaStore((s) => s.syncedAtClientMs);

  const playback = useInterpolatedPlayback({
    basePositionSecs: track?.positionSecs ?? 0,
    durationSecs: track?.durationSecs ?? 0,
    isPlaying: isPlaying && !isAnimationPaused,
    syncedAtClientMs,
    intervalMs: 250,
  });

  const { animatedUrl } = useAnimatedArtwork({
    artist: track?.artist,
    album: track?.album,
    title: track?.title,
    enabled: Boolean(track?.artworkUrl) && !isAnimationPaused,
  });

  const progressPercent = Math.min(100, Math.max(0, Math.round(playback.progress * 1000) / 10));
  const isCompact = size === '1x1' || size === '2x1';
  const discSpinning = isPlaying && !isAnimationPaused;

  return (
    <div className="relative w-full h-full flex flex-col justify-end select-none overflow-visible">
      {/* Disco CD sporgente dallo slot superiore (contenuto nella bounding box del widget) */}
      <div
        className={`relative mx-auto z-0 flex items-end justify-center overflow-hidden ${
          isCompact ? 'w-24 h-12 -mb-1' : 'w-40 h-[76px] -mb-1.5'
        }`}
      >
        <div
          className={`relative rounded-full overflow-hidden shadow-[0_8px_24px_rgba(0,0,0,0.45)] border border-white/25 bg-neutral-900 ${
            isCompact ? 'w-24 h-24 translate-y-12' : 'w-40 h-40 translate-y-[76px]'
          } ${discSpinning ? 'animate-[spin_10s_linear_infinite]' : ''}`}
          style={{
            animationPlayState: discSpinning ? 'running' : 'paused',
          }}
        >
          {track?.artworkUrl ? (
            <AnimatedCover
              staticUrl={track.artworkUrl}
              animatedUrl={animatedUrl}
              alt={track.album || track.title}
              active={!isAnimationPaused}
              isPlaying={isPlaying}
              className="relative w-full h-full overflow-hidden rounded-full"
              imgClassName="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-neutral-800 via-neutral-900 to-black">
              <Disc3 className="w-10 h-10 text-white/30" />
            </div>
          )}

          {/* Riflesso olografico + anello centrale del CD */}
          <div
            className="pointer-events-none absolute inset-0 rounded-full opacity-35 mix-blend-screen"
            style={{
              background:
                'conic-gradient(from 40deg, transparent 0deg, rgba(125,211,252,0.5) 45deg, transparent 90deg, rgba(244,114,182,0.45) 180deg, transparent 240deg, rgba(167,139,250,0.45) 300deg, transparent 360deg)',
            }}
          />
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="w-14 h-14 rounded-full border border-white/40 bg-white/25 backdrop-blur-md flex items-center justify-center shadow-inner">
              <div className="w-7 h-7 rounded-full border border-black/20 bg-neutral-300/80 flex items-center justify-center">
                <div className="w-3.5 h-3.5 rounded-full bg-neutral-700/85 shadow-inner" />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Corpo principale stile Braun / Teenage Engineering */}
      <div
        className={`relative z-10 w-full flex-1 flex flex-col justify-between rounded-[28px] bg-[#f4f5f7]/95 dark:bg-neutral-900/90 backdrop-blur-2xl border border-black/10 dark:border-white/15 shadow-[0_18px_40px_rgba(0,0,0,0.28)] ${
          isCompact ? 'px-3 pt-2.5 pb-2.5' : 'px-4 pt-3 pb-3.5'
        }`}
      >
        {/* Fessura fisica dello slot CD */}
        <div className="mx-auto w-[86%] h-1.5 rounded-full bg-neutral-900 dark:bg-black shadow-[inset_0_1px_2px_rgba(0,0,0,0.9)] mb-1.5" />

        {/* Indicatore NOW SPINNING / PAUSED */}
        <div className="flex items-center justify-center gap-1.5">
          <div className="flex items-end gap-[2px] h-2.5">
            <span
              className={`w-[2px] rounded-full bg-sky-500 transition-all ${
                discSpinning ? 'h-2.5 animate-pulse' : 'h-1 opacity-50'
              }`}
            />
            <span
              className={`w-[2px] rounded-full bg-sky-500 transition-all ${
                discSpinning ? 'h-1.5 animate-pulse [animation-delay:150ms]' : 'h-1 opacity-50'
              }`}
            />
            <span
              className={`w-[2px] rounded-full bg-sky-500 transition-all ${
                discSpinning ? 'h-2 animate-pulse [animation-delay:300ms]' : 'h-1 opacity-50'
              }`}
            />
          </div>
          <span className="text-[9px] font-semibold tracking-[0.14em] uppercase text-neutral-500 dark:text-white/55">
            {isPlaying ? 'Now Spinning' : 'Paused'}
          </span>
        </div>

        {/* Titolo & Artista */}
        <div className="text-center min-w-0 px-1">
          <h3
            className={`${
              isCompact ? 'text-xs' : 'text-[17px]'
            } font-bold tracking-tight text-neutral-900 dark:text-white truncate leading-tight`}
          >
            {track?.title || 'Nessun brano'}
          </h3>
          <p className="text-[10.5px] text-neutral-500 dark:text-white/60 truncate mt-0.5">
            {track ? `${track.artist}${track.album ? ` · ${track.album}` : ''}` : 'Spotify / Apple Music'}
          </p>
        </div>

        {/* Scrubber + Timer tabular-nums */}
        {!isCompact && (
          <div className="w-full flex flex-col gap-1 px-1">
            <div className="relative w-full h-1 rounded-full bg-neutral-300 dark:bg-white/15">
              <div
                className="h-full rounded-full bg-neutral-900 dark:bg-white transition-all duration-200"
                style={{ width: `${progressPercent}%` }}
              />
              <div
                className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-2.5 h-2.5 rounded-full bg-neutral-900 dark:bg-white shadow"
                style={{ left: `${progressPercent}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[9.5px] font-medium text-neutral-500 dark:text-white/55 tabular-nums">
              <span>{playback.elapsedText}</span>
              <span>{playback.durationText}</span>
            </div>
          </div>
        )}

        {/* Controlli: Prev / Play Iridiscente / Next */}
        <div className="flex items-center justify-center gap-5 pt-0.5">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onPrevious();
            }}
            className="p-1.5 rounded-full text-neutral-800 dark:text-white/85 hover:bg-black/5 dark:hover:bg-white/10 transition-colors active:scale-90 cursor-pointer"
            aria-label="Traccia precedente"
          >
            <SkipBack size={isCompact ? 13 : 16} fill="currentColor" />
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onPlayPause();
            }}
            className={`${
              isCompact ? 'w-8 h-8' : 'w-10 h-10'
            } rounded-full flex items-center justify-center text-white shadow-[0_6px_16px_rgba(99,102,241,0.35)] transition-transform active:scale-95 hover:scale-105 cursor-pointer`}
            style={{
              background:
                'radial-gradient(circle at 30% 25%, #bae6fd 0%, #818cf8 42%, #f472b6 75%, #fbbf24 100%)',
            }}
            aria-label={isPlaying ? 'Pausa' : 'Riproduci'}
          >
            {isPlaying ? (
              <Pause size={isCompact ? 13 : 16} fill="currentColor" />
            ) : (
              <Play size={isCompact ? 13 : 16} fill="currentColor" className="translate-x-0.5" />
            )}
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onNext();
            }}
            className="p-1.5 rounded-full text-neutral-800 dark:text-white/85 hover:bg-black/5 dark:hover:bg-white/10 transition-colors active:scale-90 cursor-pointer"
            aria-label="Traccia successiva"
          >
            <SkipForward size={isCompact ? 13 : 16} fill="currentColor" />
          </button>
        </div>
      </div>
    </div>
  );
};
