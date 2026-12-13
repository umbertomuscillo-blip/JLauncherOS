import type { FC } from 'react';
import { Play, Pause, SkipBack, SkipForward } from 'lucide-react';
import type { MediaTrackInfo, WidgetSize } from '~types';
import { useLauncherState } from '@/context/LauncherStateContext';
import { useVisibilityPause } from '@/context/VisibilityPauseContext';
import { getMessages, type LaunchMeLang } from '@/i18n/launchmeLocale';
import { useSystemMediaStore } from '@/stores/useSystemMediaStore';
import { useInterpolatedPlayback } from '@/hooks/useInterpolatedPlayback';
import { useAnimatedArtwork } from '@/hooks/useAnimatedArtwork';
import { AnimatedCover } from '@/components/music/AnimatedCover';

interface FullCoverMusicWidgetProps {
  track: MediaTrackInfo | null;
  isPlaying: boolean;
  size?: WidgetSize;
  onPlayPause: () => void;
  onNext: () => void;
  onPrevious: () => void;
}

export const FullCoverMusicWidget: FC<FullCoverMusicWidgetProps> = ({
  track,
  isPlaying,
  size = '2x1',
  onPlayPause,
  onNext,
  onPrevious,
}) => {
  const { isAnimationPaused } = useVisibilityPause();
  const { theme } = useLauncherState();
  const syncedAtClientMs = useSystemMediaStore((s) => s.syncedAtClientMs);
  const lang: LaunchMeLang = (theme.language as LaunchMeLang) || 'it';
  const msg = getMessages(lang);

  const playback = useInterpolatedPlayback({
    basePositionSecs: track?.positionSecs ?? 0,
    durationSecs: track?.durationSecs ?? 0,
    isPlaying: isPlaying && !isAnimationPaused,
    syncedAtClientMs,
    intervalMs: 250,
  });

  const progressPercent = Math.round(playback.progress * 1000) / 10;
  const is1x1 = size === '1x1';
  const { animatedUrl } = useAnimatedArtwork({
    artist: track?.artist,
    album: track?.album,
    title: track?.title,
    enabled: Boolean(track?.artworkUrl) && !isAnimationPaused,
  });

  return (
    <div
      className={`relative w-full h-full flex flex-col justify-between ${
        is1x1 ? 'p-2.5' : 'p-4'
      } rounded-3xl overflow-hidden text-white select-none shadow-2xl border border-white/15 group`}
    >
      {/* Full-bleed Album Artwork (Static + Apple Music Motion .m3u8) */}
      {track?.artworkUrl ? (
        <AnimatedCover
          staticUrl={track.artworkUrl}
          animatedUrl={animatedUrl}
          alt={track.album}
          active={!isAnimationPaused}
          isPlaying={isPlaying}
          className="absolute inset-0 w-full h-full overflow-hidden"
          imgClassName={`w-full h-full object-cover object-center transition-transform duration-700 ${
            isPlaying ? 'scale-105' : 'scale-100 group-hover:scale-105'
          }`}
        />
      ) : (
        <div className="absolute inset-0 bg-gradient-to-br from-rose-950 via-neutral-900 to-black" />
      )}

      {/* Subtle legibility gradient without washing artwork */}
      <div className="absolute inset-0 bg-gradient-to-t from-black/88 via-black/25 to-black/15 pointer-events-none" />

      {/* Top-Left Floating Dark Frosted Capsule Badge (solo artista/album: mai titolo duplicato in 2x2 #3.2!) */}
      {!is1x1 && (
        <div className="relative z-10 flex items-start justify-start w-full">
          <div className="flex items-center gap-2 p-1.5 pr-3 rounded-xl bg-black/55 backdrop-blur-xl border border-white/15 shadow-lg max-w-[88%]">
            <div className="w-7 h-7 rounded-lg overflow-hidden bg-white/10 shrink-0 border border-white/15">
              {track?.artworkUrl ? (
                <img src={track.artworkUrl} alt={track.album} className="w-full h-full object-cover" />
              ) : (
                <div className="w-full h-full bg-white/10" />
              )}
            </div>
            <div className="flex flex-col min-w-0 leading-tight">
              <span className="text-[11px] font-bold text-white truncate">
                {track?.artist || msg.noPlayer}
              </span>
              <span className="text-[9.5px] text-white/75 truncate">
                {track?.album || msg.noTrack}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Bottom: Titolo unico fuori capsula (anche in 2x1!) + Scrubber + Controlli completi */}
      <div className={`relative z-10 flex flex-col ${is1x1 ? 'gap-1.5 my-auto' : 'gap-2 mt-auto'}`}>
        <h3
          className={`${
            is1x1 ? 'text-xs text-center' : size === '2x1' ? 'text-sm' : 'text-xl sm:text-2xl'
          } font-bold text-white tracking-tight drop-shadow-md truncate`}
        >
          {track?.title || msg.noTrack}
        </h3>
        {is1x1 && (
          <p className="text-[10px] text-white/70 text-center truncate -mt-1">
            {track?.artist || msg.noPlayer}
          </p>
        )}

        <div className="w-full flex flex-col gap-1">
          {!is1x1 && (
            <div className="flex justify-between text-[10px] text-white/85 font-semibold tabular-nums">
              <span>{playback.elapsedText}</span>
              <span>{playback.durationText}</span>
            </div>
          )}
          <div className="w-full h-1 bg-white/30 rounded-full overflow-hidden backdrop-blur-sm">
            <div
              className="h-full bg-white rounded-full transition-all duration-300"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>

        <div className={`flex items-center justify-center ${is1x1 ? 'gap-3' : 'gap-6'} pt-0.5`}>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onPrevious();
            }}
            className="p-1 text-white/90 hover:text-white transition-transform active:scale-90 cursor-pointer"
            title="Previous"
          >
            <SkipBack size={16} fill="currentColor" />
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onPlayPause();
            }}
            className="p-1 text-white hover:text-white/90 transition-transform active:scale-90 cursor-pointer"
            title={isPlaying ? 'Pause' : 'Play'}
          >
            {isPlaying ? (
              <Pause size={18} fill="currentColor" />
            ) : (
              <Play size={18} fill="currentColor" />
            )}
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onNext();
            }}
            className="p-1 text-white/90 hover:text-white transition-transform active:scale-90 cursor-pointer"
            title="Next"
          >
            <SkipForward size={16} fill="currentColor" />
          </button>
        </div>
      </div>
    </div>
  );
};
