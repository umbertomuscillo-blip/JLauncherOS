import type { FC } from 'react';
import { Play, Pause, SkipBack, SkipForward } from 'lucide-react';
import type { MediaTrackInfo, WidgetSize } from '~types';
import { useLauncherState } from '@/context/LauncherStateContext';
import { getMessages, type LaunchMeLang } from '@/i18n/launchmeLocale';

interface FullCoverMusicWidgetProps {
  track: MediaTrackInfo | null;
  isPlaying: boolean;
  size?: WidgetSize;
  onPlayPause: () => void;
  onNext: () => void;
  onPrevious: () => void;
}

function formatTime(secs: number): string {
  const m = Math.floor(secs / 60);
  const s = Math.floor(secs % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export const FullCoverMusicWidget: FC<FullCoverMusicWidgetProps> = ({
  track,
  isPlaying,
  size = '2x1',
  onPlayPause,
  onNext,
  onPrevious,
}) => {
  const { theme } = useLauncherState();
  const lang: LaunchMeLang = (theme.language as LaunchMeLang) || 'it';
  const msg = getMessages(lang);

  const progressPercent =
    track && track.durationSecs > 0
      ? Math.min(100, (track.positionSecs / track.durationSecs) * 100)
      : 38;

  return (
    <div className="relative w-full h-full flex flex-col justify-between p-4 rounded-3xl overflow-hidden text-white select-none shadow-2xl border border-white/15 group">
      {/* Full-bleed Album Artwork */}
      {track?.artworkUrl ? (
        <img
          src={track.artworkUrl}
          alt={track.album}
          className={`absolute inset-0 w-full h-full object-cover object-center transition-transform duration-700 ${
            isPlaying ? 'scale-105' : 'scale-100 group-hover:scale-105'
          }`}
        />
      ) : (
        <div className="absolute inset-0 bg-gradient-to-br from-rose-950 via-neutral-900 to-black" />
      )}

      {/* Subtle legibility gradient without washing artwork */}
      <div className="absolute inset-0 bg-gradient-to-t from-black/82 via-black/15 to-black/10 pointer-events-none" />

      {/* Top-Left Floating Dark Frosted Capsule Badge (LaunchMe exact) */}
      <div className="relative z-10 flex items-start justify-start w-full">
        <div className="flex items-center gap-2 p-1.5 pr-3 rounded-xl bg-black/50 backdrop-blur-xl border border-white/15 shadow-lg max-w-[82%]">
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
            <span className="text-[10px] text-white/75 truncate">
              {track?.album || msg.noTrack}
            </span>
          </div>
        </div>
      </div>

      {/* Bottom: Bold Title + White Scrubber + Borderless White Controls */}
      <div className="relative z-10 flex flex-col gap-2 mt-auto">
        {size !== '2x1' && (
          <h3 className="text-2xl font-bold text-white tracking-tight drop-shadow-md truncate">
            {track?.title || msg.noTrack}
          </h3>
        )}

        <div className="w-full flex flex-col gap-1">
          <div className="flex justify-between text-[10px] text-white/85 font-semibold tabular-nums">
            <span>{formatTime(track?.positionSecs ?? 80)}</span>
            <span>{formatTime(track?.durationSecs ?? 147)}</span>
          </div>
          <div className="w-full h-1 bg-white/30 rounded-full overflow-hidden backdrop-blur-sm">
            <div
              className="h-full bg-white rounded-full transition-all duration-300"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>

        <div className="flex items-center justify-center gap-6 pt-0.5">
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
