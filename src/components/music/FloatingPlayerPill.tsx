import React from 'react';
import {
  AlignLeft,
  Disc3,
  Image as ImageIcon,
  Layers,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  X,
} from 'lucide-react';

export interface FloatingPlayerPillProps {
  title: string;
  artist: string;
  artworkUrl?: string;
  isPlaying: boolean;
  hasTrack: boolean;
  progress: number;
  durationSecs: number;
  elapsedText: string;
  remainingText: string;
  showVinyl: boolean;
  showCover: boolean;
  showLyrics: boolean;
  blurredCoverLayer?: boolean;
  onToggleVinyl: () => void;
  onToggleCover: () => void;
  onToggleLyrics: () => void;
  onToggleBlurredCoverLayer?: () => void;
  onPlayPause: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSeekSecs: (secs: number) => void;
  lyricsSettingsOpen: boolean;
  onToggleLyricsSettings: () => void;
  isLocalAudio: boolean;
  onClearLocalAudio: () => void;
}

export const FloatingPlayerPill: React.FC<FloatingPlayerPillProps> = ({
  title,
  artist,
  artworkUrl,
  isPlaying,
  hasTrack,
  progress,
  durationSecs,
  elapsedText,
  remainingText,
  showVinyl,
  showCover,
  showLyrics,
  blurredCoverLayer = true,
  onToggleVinyl,
  onToggleCover,
  onToggleLyrics,
  onToggleBlurredCoverLayer,
  onPlayPause,
  onPrev,
  onNext,
  onSeekSecs,
  lyricsSettingsOpen,
  onToggleLyricsSettings,
  isLocalAudio,
  onClearLocalAudio,
}) => {
  const handleScrub = (e: React.MouseEvent<HTMLDivElement>) => {
    if (durationSecs <= 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    onSeekSecs(ratio * durationSecs);
  };

  return (
    <div className="pointer-events-auto relative z-40 flex flex-col items-center gap-2">
      {isLocalAudio && (
        <button
          type="button"
          onClick={onClearLocalAudio}
          className="flex items-center gap-1.5 rounded-full border border-white/15 bg-black/70 px-3 py-1 text-[11px] font-medium text-white/80 backdrop-blur-xl transition hover:bg-black/85"
        >
          <span>File Locale</span>
          <X className="h-3 w-3 text-white/60" />
        </button>
      )}

      <div className="flex items-center gap-3 rounded-[22px] border border-white/16 bg-[#101218]/78 px-3.5 py-2 text-white shadow-[0_18px_50px_rgba(0,0,0,0.65)] backdrop-blur-2xl">
        {/* Transport controls */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onPrev}
            aria-label="Traccia precedente"
            className="flex h-8 w-8 items-center justify-center rounded-full text-white/75 transition hover:bg-white/10 hover:text-white active:scale-95"
          >
            <SkipBack className="h-4 w-4 fill-current" />
          </button>
          <button
            type="button"
            onClick={onPlayPause}
            aria-label={isPlaying ? 'Pausa' : 'Riproduci'}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-black transition hover:scale-105 active:scale-95"
          >
            {isPlaying ? (
              <Pause className="h-4 w-4 fill-current" />
            ) : (
              <Play className="h-4 w-4 translate-x-[1px] fill-current" />
            )}
          </button>
          <button
            type="button"
            onClick={onNext}
            aria-label="Traccia successiva"
            className="flex h-8 w-8 items-center justify-center rounded-full text-white/75 transition hover:bg-white/10 hover:text-white active:scale-95"
          >
            <SkipForward className="h-4 w-4 fill-current" />
          </button>
        </div>

        <div className="h-6 w-px bg-white/12" />

        {/* Track summary + scrubber */}
        <div className="flex min-w-[180px] max-w-[260px] items-center gap-2.5">
          {artworkUrl ? (
            <img
              src={artworkUrl}
              alt={title}
              className="h-8 w-8 shrink-0 rounded-lg object-cover ring-1 ring-white/15"
            />
          ) : (
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/10">
              <Disc3 className="h-4 w-4 text-white/60" />
            </div>
          )}

          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold leading-tight text-white">
              {hasTrack ? title : 'Nessun brano'}
            </p>
            <p className="truncate text-[11px] leading-tight text-white/55">
              {hasTrack ? artist : 'Spotify / Apple Music'}
            </p>
            <div className="mt-1 flex items-center gap-1.5">
              <span className="text-[9px] tabular-nums text-white/45">{elapsedText}</span>
              <div
                onClick={handleScrub}
                role="slider"
                aria-label="Avanzamento brano"
                aria-valuenow={Math.round(progress * 100)}
                aria-valuemin={0}
                aria-valuemax={100}
                tabIndex={0}
                className="group relative h-1.5 flex-1 cursor-pointer rounded-full bg-white/16"
              >
                <div
                  className="h-full rounded-full bg-white transition-[width] duration-75"
                  style={{ width: `${Math.round(progress * 1000) / 10}%` }}
                />
              </div>
              <span className="text-[9px] tabular-nums text-white/45">{remainingText}</span>
            </div>
          </div>
        </div>

        <div className="h-6 w-px bg-white/12" />

        {/* View toggles combinabili: Vinile | Cover | Testo */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onToggleVinyl}
            title="Vinile (combinabile con Testo)"
            className={`flex h-8 w-8 items-center justify-center rounded-xl transition ${
              showVinyl
                ? 'bg-white text-black shadow-sm'
                : 'text-white/65 hover:bg-white/10 hover:text-white'
            }`}
          >
            <Disc3 className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onToggleCover}
            title="Copertina Fullscreen"
            className={`flex h-8 w-8 items-center justify-center rounded-xl transition ${
              showCover
                ? 'bg-white text-black shadow-sm'
                : 'text-white/65 hover:bg-white/10 hover:text-white'
            }`}
          >
            <ImageIcon className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onToggleLyrics}
            title="Testo VoxelVerse (combinabile con Vinile)"
            className={`flex h-8 w-8 items-center justify-center rounded-xl transition ${
              showLyrics
                ? 'bg-white text-black shadow-sm'
                : 'text-white/65 hover:bg-white/10 hover:text-white'
            }`}
          >
            <AlignLeft className="h-4 w-4" />
          </button>
          {showVinyl && showLyrics && onToggleBlurredCoverLayer && (
            <button
              type="button"
              onClick={onToggleBlurredCoverLayer}
              title="Layer Copertina Blurrata sotto Vinile + Testo"
              className={`flex h-8 w-8 items-center justify-center rounded-xl transition ${
                blurredCoverLayer
                  ? 'bg-white/25 text-white ring-1 ring-white/35'
                  : 'text-white/55 hover:bg-white/10 hover:text-white'
              }`}
            >
              <Layers className="h-3.5 w-3.5" />
            </button>
          )}
          {showLyrics && (
            <button
              type="button"
              onClick={onToggleLyricsSettings}
              title="Stile VoxelVerse & Offset"
              className={`flex h-8 w-8 items-center justify-center rounded-xl transition ${
                lyricsSettingsOpen
                  ? 'bg-white/25 text-white'
                  : 'text-white/60 hover:bg-white/10 hover:text-white'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
