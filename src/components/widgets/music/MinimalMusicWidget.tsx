import { type FC } from 'react';
import { Play, Pause, SkipBack, SkipForward, Music2 } from 'lucide-react';
import type { MediaTrackInfo, WidgetSize } from '~types';
import { useVisibilityPause } from '@/context/VisibilityPauseContext';
import { useAnimatedArtwork } from '@/hooks/useAnimatedArtwork';
import { AnimatedCover } from '@/components/music/AnimatedCover';

interface MinimalMusicWidgetProps {
  track: MediaTrackInfo | null;
  isPlaying: boolean;
  size: WidgetSize;
  onPlayPause: () => void;
  onNext: () => void;
  onPrevious: () => void;
}

function formatTime(secs: number): string {
  const m = Math.floor(secs / 60);
  const s = Math.floor(secs % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export const MinimalMusicWidget: FC<MinimalMusicWidgetProps> = ({
  track,
  isPlaying,
  size,
  onPlayPause,
  onNext,
  onPrevious,
}) => {
  const { isAnimationPaused } = useVisibilityPause();
  const is1x1 = size === '1x1';
  const { animatedUrl } = useAnimatedArtwork({
    artist: track?.artist,
    album: track?.album,
    title: track?.title,
    enabled: Boolean(track?.artworkUrl) && !isAnimationPaused,
  });
  const progressPercent =
    track && track.durationSecs > 0
      ? Math.min(100, (track.positionSecs / track.durationSecs) * 100)
      : 0;

  if (is1x1) {
    return (
      <div className="relative w-full h-full flex flex-col items-center justify-between p-2.5 rounded-3xl bg-neutral-900/75 backdrop-blur-xl border border-white/18 overflow-hidden text-white select-none shadow-2xl">
        {track?.artworkUrl ? (
          <img
            src={track.artworkUrl}
            alt={track.title}
            className="absolute inset-0 w-full h-full object-cover opacity-35 blur-sm scale-110"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-indigo-950/50 via-purple-950/30 to-black/60" />
        )}
        <div className="relative z-10 w-full flex items-center justify-between gap-1.5">
          <div className="w-7 h-7 rounded-lg overflow-hidden bg-white/10 border border-white/20 shrink-0 flex items-center justify-center">
            {track?.artworkUrl ? (
              <AnimatedCover
                staticUrl={track.artworkUrl}
                animatedUrl={animatedUrl}
                alt={track.album}
                active={!isAnimationPaused}
                isPlaying={isPlaying}
                className="relative w-full h-full overflow-hidden"
                imgClassName="w-full h-full object-cover"
              />
            ) : (
              <Music2 size={12} className={isPlaying ? 'text-green-400' : 'text-white/50'} />
            )}
          </div>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onPlayPause();
            }}
            className="p-2 rounded-full bg-white/22 hover:bg-white/32 text-white shadow-lg backdrop-blur-md transition-all active:scale-95 cursor-pointer"
            aria-label={isPlaying ? 'Pausa' : 'Riproduci'}
          >
            {isPlaying ? <Pause size={14} fill="currentColor" /> : <Play size={14} fill="currentColor" className="translate-x-0.5" />}
          </button>
        </div>
        <div className="relative z-10 w-full text-left min-w-0">
          <p className="text-[11px] font-bold truncate leading-tight">{track?.title || 'Nessun brano'}</p>
          <p className="text-[9.5px] text-white/65 truncate leading-tight">{track?.artist || 'Spotify / Music'}</p>
        </div>
      </div>
    );
  }

  const isSquareLarge = size === '2x2';

  return (
    <div className="relative w-full h-full flex flex-col justify-between p-3.5 rounded-3xl bg-neutral-900/72 backdrop-blur-2xl border border-white/20 shadow-2xl overflow-hidden text-white select-none group">
      {/* Dynamic ambient backdrop */}
      {track?.artworkUrl && (
        <div
          className="absolute inset-0 bg-cover bg-center opacity-35 blur-2xl scale-115 pointer-events-none transition-all duration-700"
          style={{ backgroundImage: `url(${track.artworkUrl})` }}
        />
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-black/82 via-black/40 to-black/20 pointer-events-none" />

      {/* Main header: cover + full-width track & artist */}
      <div className={`relative z-10 flex ${isSquareLarge ? 'flex-col items-center text-center gap-3 my-auto' : 'items-center gap-3'} w-full`}>
        {/* Cover thumbnail */}
        <div className={`relative ${isSquareLarge ? 'w-28 h-28 rounded-2xl' : 'w-11 h-11 rounded-xl'} overflow-hidden bg-neutral-800/80 border border-white/20 shrink-0 shadow-xl`}>
          {track?.artworkUrl ? (
            <AnimatedCover
              staticUrl={track.artworkUrl}
              animatedUrl={animatedUrl}
              alt={track.album}
              active={!isAnimationPaused}
              isPlaying={isPlaying}
              className="relative w-full h-full overflow-hidden"
              imgClassName="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-indigo-600 to-purple-800 text-white/80">
              <Music2 size={isSquareLarge ? 32 : 18} />
            </div>
          )}
        </div>

        {/* Track & Artist Info */}
        <div className="flex-1 min-w-0 w-full flex flex-col justify-center">
          <p className={`${isSquareLarge ? 'text-base' : 'text-[13px]'} font-bold leading-snug truncate text-white drop-shadow-sm`}>
            {track?.title || 'Inattivo'}
          </p>
          <p className="text-[11px] leading-snug text-white/70 truncate drop-shadow-xs">
            {track?.artist ? `${track.artist}${track.album ? ` — ${track.album}` : ''}` : 'Nessun player attivo'}
          </p>
        </div>
      </div>

      {/* Bottom row: progress timeline + compact playback controls */}
      <div className="relative z-10 w-full mt-2 flex items-center gap-2.5">
        <div className="flex-1 min-w-0 flex flex-col gap-1">
          <div className="w-full h-1 bg-white/15 rounded-full overflow-hidden">
            <div
              className="h-full bg-white/85 rounded-full transition-all duration-300"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
          {size !== '2x1' && (
            <div className="flex justify-between text-[10px] text-white/50 font-mono">
              <span>{formatTime(track?.positionSecs || 0)}</span>
              <span>{formatTime(track?.durationSecs || 0)}</span>
            </div>
          )}
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onPrevious();
            }}
            className="p-1.5 rounded-lg text-white/75 hover:text-white hover:bg-white/15 transition-all active:scale-95 cursor-pointer"
            title="Precedente"
          >
            <SkipBack size={14} />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onPlayPause();
            }}
            className="p-1.5 rounded-lg bg-white/20 hover:bg-white/30 text-white shadow-sm backdrop-blur-md transition-all active:scale-95 cursor-pointer"
            title={isPlaying ? 'Pausa' : 'Riproduci'}
          >
            {isPlaying ? <Pause size={14} fill="currentColor" /> : <Play size={14} fill="currentColor" className="translate-x-0.5" />}
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onNext();
            }}
            className="p-1.5 rounded-lg text-white/75 hover:text-white hover:bg-white/15 transition-all active:scale-95 cursor-pointer"
            title="Successiva"
          >
            <SkipForward size={14} />
          </button>
        </div>
      </div>
    </div>
  );
};
