import { useState, type FC } from 'react';
import { Play, Pause, SkipBack, SkipForward, Sparkles } from 'lucide-react';
import type { MediaTrackInfo, WidgetSize } from '~types';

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
  const [canvasActive, setCanvasActive] = useState<boolean>(true);

  const progressPercent =
    track && track.durationSecs > 0
      ? Math.min(100, (track.positionSecs / track.durationSecs) * 100)
      : 0;

  return (
    <div className="relative w-full h-full flex flex-col justify-between p-4 rounded-3xl overflow-hidden text-white select-none shadow-2xl border border-white/20 group">
      {/* Spotify Canvas Dynamic / Breathing Background */}
      {track?.artworkUrl ? (
        <div className="absolute inset-0 overflow-hidden">
          <img
            src={track.artworkUrl}
            alt={track.album}
            className={`w-full h-full object-cover object-center transition-all duration-1000 ${
              canvasActive && isPlaying
                ? 'scale-110 filter saturate-125'
                : 'scale-100 group-hover:scale-105'
            }`}
          />
          {/* Animated Atmospheric Color Blurs for living Canvas feel */}
          {canvasActive && isPlaying && (
            <>
              <div
                className="absolute -top-12 -left-12 w-48 h-48 rounded-full blur-3xl opacity-40 mix-blend-screen animate-pulse pointer-events-none"
                style={{ backgroundColor: '#22d3ee' }}
              />
              <div
                className="absolute -bottom-12 -right-12 w-48 h-48 rounded-full blur-3xl opacity-35 mix-blend-screen pointer-events-none"
                style={{ backgroundColor: '#f43f5e' }}
              />
            </>
          )}
        </div>
      ) : (
        <div className="absolute inset-0 bg-gradient-to-br from-indigo-900 via-purple-950 to-neutral-950" />
      )}

      {/* Dark frosted overlay for optimal high-contrast typography */}
      <div className="absolute inset-0 bg-gradient-to-t from-black/92 via-black/45 to-black/30 backdrop-blur-[1.5px]" />

      {/* Top bar: Glass Capsule Badge (comp-accurate) & Spotify Equalizer */}
      <div className="relative z-10 flex items-start justify-between w-full gap-2">
        {/* Floating Frosted Glass Capsule Badge */}
        <div className="flex items-center gap-2 p-1.5 pr-3 rounded-2xl bg-black/45 backdrop-blur-xl border border-white/15 shadow-xl max-w-[70%]">
          <div className="w-7 h-7 rounded-lg overflow-hidden bg-white/10 shrink-0 border border-white/20 shadow-sm">
            {track?.artworkUrl ? (
              <img src={track.artworkUrl} alt={track.album} className="w-full h-full object-cover" />
            ) : (
              <div className="w-full h-full bg-indigo-600/60" />
            )}
          </div>
          <div className="flex flex-col min-w-0">
            <span className="text-[11px] font-bold text-white/95 truncate leading-tight">
              {track?.title || 'Inattivo'}
            </span>
            <span className="text-[9px] text-white/70 truncate leading-tight">
              {track?.artist ? `${track.artist} — ${track.album}` : 'Nessun player'}
            </span>
          </div>
        </div>

        {/* Right side: Spotify Equalizer & Canvas Mode Toggle */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setCanvasActive((prev) => !prev);
            }}
            aria-label="Toggle Spotify Canvas Mode"
            title="Toggle Canvas Mode (Animazione dinamica)"
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full border transition-all text-[10px] font-semibold tracking-wider uppercase cursor-pointer ${
              canvasActive
                ? 'bg-emerald-500/25 border-emerald-400/40 text-emerald-300 shadow-[0_0_12px_rgba(52,211,153,0.3)]'
                : 'bg-black/30 border-white/15 text-white/60 hover:text-white'
            }`}
          >
            <Sparkles size={11} className={canvasActive && isPlaying ? 'animate-spin' : ''} />
            <span>Canvas</span>
          </button>

          {/* Animated Equalizer Waveform */}
          {isPlaying && (
            <div className="flex items-end gap-0.5 h-4 px-2 py-1 rounded-full bg-black/40 backdrop-blur-md border border-white/10">
              <span className="w-0.5 h-2.5 bg-emerald-400 rounded-full animate-bounce [animation-delay:-0.3s]" />
              <span className="w-0.5 h-3.5 bg-emerald-300 rounded-full animate-bounce [animation-delay:-0.15s]" />
              <span className="w-0.5 h-2 bg-cyan-300 rounded-full animate-bounce [animation-delay:-0.45s]" />
              <span className="w-0.5 h-3 bg-emerald-400 rounded-full animate-bounce" />
            </div>
          )}
        </div>
      </div>

      {/* Center & Bottom: Bold Editorial Title and Transport Controls */}
      <div className="relative z-10 flex flex-col gap-2 mt-auto">
        {size !== '2x1' && (
          <div>
            <h3 className="text-2xl sm:text-3xl font-black text-white tracking-tight drop-shadow-lg truncate">
              {track?.title || 'Nessun brano'}
            </h3>
            <p className="text-xs text-white/75 font-medium truncate drop-shadow-sm mt-0.5">
              {track?.artist ? `${track.artist} • ${track.album}` : 'Avvia Spotify o Musica'}
            </p>
          </div>
        )}

        {/* Precision Progress Bar */}
        <div className="w-full flex flex-col gap-1">
          <div className="w-full h-1 bg-white/20 rounded-full overflow-hidden backdrop-blur-md">
            <div
              className="h-full bg-white rounded-full transition-all duration-300 shadow-[0_0_8px_rgba(255,255,255,0.8)]"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
          <div className="flex justify-between text-[10px] text-white/70 font-mono">
            <span>{formatTime(track?.positionSecs || 0)}</span>
            <span>{formatTime(track?.durationSecs || 0)}</span>
          </div>
        </div>

        {/* Glassmorphic Playback Controls with Emil Kowalski micro-press */}
        <div className="flex items-center justify-center gap-3 py-0.5">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onPrevious();
            }}
            className="p-1.5 sm:p-2 rounded-full bg-black/35 hover:bg-white/20 text-white/85 hover:text-white border border-white/15 backdrop-blur-md transition-all active:scale-90 cursor-pointer shadow-lg"
            title="Precedente"
          >
            <SkipBack size={15} />
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onPlayPause();
            }}
            className="p-2 sm:p-2.5 rounded-full bg-white text-black hover:bg-white/95 shadow-2xl transition-all active:scale-90 cursor-pointer"
            title={isPlaying ? 'Pausa' : 'Riproduci'}
          >
            {isPlaying ? (
              <Pause size={16} fill="currentColor" />
            ) : (
              <Play size={16} fill="currentColor" className="translate-x-0.5" />
            )}
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onNext();
            }}
            className="p-1.5 sm:p-2 rounded-full bg-black/35 hover:bg-white/20 text-white/85 hover:text-white border border-white/15 backdrop-blur-md transition-all active:scale-90 cursor-pointer shadow-lg"
            title="Successiva"
          >
            <SkipForward size={15} />
          </button>
        </div>
      </div>
    </div>
  );
};
