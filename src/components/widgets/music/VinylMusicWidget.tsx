import { useState, type FC } from 'react';
import { Play, Pause, SkipBack, SkipForward, Disc, Sparkles } from 'lucide-react';
import type { MediaTrackInfo, WidgetSize } from '~types';
import { useVisibilityPause } from '@/context/VisibilityPauseContext';

type VinylSkin = 'splatter' | 'white' | 'classic';

interface VinylMusicWidgetProps {
  track: MediaTrackInfo | null;
  isPlaying: boolean;
  size?: WidgetSize;
  onPlayPause: () => void;
  onNext: () => void;
  onPrevious: () => void;
}

export const VinylMusicWidget: FC<VinylMusicWidgetProps> = ({
  track,
  isPlaying,
  onPlayPause,
  onNext,
  onPrevious,
}) => {
  const { isAnimationPaused } = useVisibilityPause();
  const [skin, setSkin] = useState<VinylSkin>('splatter');
  const shouldSpin = isPlaying && !isAnimationPaused;

  const cycleSkin = (e: React.MouseEvent) => {
    e.stopPropagation();
    const skins: VinylSkin[] = ['splatter', 'white', 'classic'];
    setSkin((prev) => {
      const nextIdx = (skins.indexOf(prev) + 1) % skins.length;
      return skins[nextIdx] ?? 'classic';
    });
  };

  // Stili grafici dei 3 tipi di vinile tratti dalle reference UI
  const getVinylBackground = () => {
    if (skin === 'splatter') {
      return 'radial-gradient(circle at 45% 45%, rgba(6,182,212,0.85) 0%, rgba(14,116,144,0.4) 35%, rgba(255,255,255,0.7) 65%, rgba(6,182,212,0.6) 85%, #0891b2 100%)';
    }
    if (skin === 'white') {
      return 'radial-gradient(circle at 50% 50%, #ffffff 0%, #f1f5f9 40%, #e2e8f0 70%, #cbd5e1 100%)';
    }
    return 'repeating-radial-gradient(circle at center, #111 0px, #1c1c1c 1px, #0e0e0e 3px, #181818 4px)';
  };

  return (
    <div className="relative w-full h-full flex flex-col justify-between p-3.5 rounded-3xl bg-neutral-950/80 backdrop-blur-2xl border border-white/20 shadow-2xl overflow-hidden text-white select-none group">
      {/* Dynamic ambient color glow */}
      {track?.artworkUrl && (
        <div
          className="absolute -top-10 -left-10 w-40 h-40 rounded-full opacity-25 blur-2xl pointer-events-none"
          style={{ backgroundImage: `url(${track.artworkUrl})`, backgroundSize: 'cover' }}
        />
      )}

      {/* Main Turntable Layout */}
      <div className="relative z-10 flex-1 flex items-center justify-around gap-2 overflow-hidden">
        {/* Turntable Platter & Vinyl Disc */}
        <div
          role="button"
          tabIndex={0}
          onClick={cycleSkin}
          className="relative w-28 h-28 sm:w-32 sm:h-32 shrink-0 flex items-center justify-center cursor-pointer group/disc"
          title="Clicca per cambiare finitura del vinile (Splatter / White / Classic)"
        >
          {/* Vinyl Record */}
          <div
            className={`relative w-full h-full rounded-full border shadow-2xl flex items-center justify-center overflow-hidden transition-transform duration-700 ${
              skin === 'white'
                ? 'border-white/50 shadow-[0_8px_30px_rgba(255,255,255,0.18)]'
                : skin === 'splatter'
                ? 'border-cyan-300/40 shadow-[0_8px_30px_rgba(6,182,212,0.35)]'
                : 'border-neutral-800 shadow-[0_8px_24px_rgba(0,0,0,0.6)]'
            }`}
            style={{
              animation: 'spin 2.2s linear infinite',
              animationPlayState: shouldSpin ? 'running' : 'paused',
              willChange: 'transform',
              transform: 'translateZ(0)',
              background: getVinylBackground(),
            }}
          >
            {/* Splatter ink effect dots for 'splatter' skin */}
            {skin === 'splatter' && (
              <div
                className="absolute inset-0 pointer-events-none opacity-80 mix-blend-overlay"
                style={{
                  backgroundImage:
                    'radial-gradient(circle at 30% 30%, #06b6d4 1.5px, transparent 2px), radial-gradient(circle at 70% 65%, #0891b2 2px, transparent 3px), radial-gradient(circle at 40% 80%, #0e7490 2px, transparent 2.5px), radial-gradient(circle at 80% 25%, #22d3ee 1.5px, transparent 2px)',
                  backgroundSize: '36px 36px, 48px 48px, 40px 40px, 32px 32px',
                }}
              />
            )}

            {/* Vinyl Sheen Highlight (Conic Gradient) */}
            <div
              className={`absolute inset-0 rounded-full pointer-events-none mix-blend-overlay ${
                skin === 'white' ? 'opacity-30' : 'opacity-40'
              }`}
              style={{
                background:
                  'conic-gradient(from 45deg, transparent 0deg, rgba(255,255,255,0.35) 50deg, transparent 100deg, transparent 180deg, rgba(255,255,255,0.35) 230deg, transparent 280deg)',
              }}
            />

            {/* Center Album Art Label */}
            <div className="relative w-11 h-11 sm:w-12 sm:h-12 rounded-full overflow-hidden border-2 border-neutral-900 shadow-md flex items-center justify-center bg-neutral-900">
              {track?.artworkUrl ? (
                <img
                  src={track.artworkUrl}
                  alt={track.album}
                  className="w-full h-full object-cover"
                />
              ) : (
                <Disc size={20} className="text-white/60" />
              )}
              {/* Spindle hole */}
              <div className="absolute w-2 h-2 rounded-full bg-neutral-900 border border-neutral-700 shadow-inner" />
            </div>
          </div>

          {/* Tonearm (Braccio della testina) */}
          <div
            className="absolute top-1 right-1 w-6 h-18 pointer-events-none origin-top-right transition-transform duration-700 ease-out z-20"
            style={{
              transform: shouldSpin ? 'rotate(24deg)' : 'rotate(0deg)',
            }}
          >
            {/* Pivot base */}
            <div className="absolute top-0 right-0 w-4 h-4 rounded-full bg-neutral-200 border border-neutral-400 shadow-md" />
            {/* Metal arm */}
            <div className="absolute top-2 right-1.5 w-1 h-16 bg-gradient-to-b from-neutral-200 via-neutral-300 to-neutral-100 rounded-full shadow-sm" />
            {/* Headshell / Cartridge */}
            <div className="absolute bottom-0 right-0 w-2.5 h-4 bg-amber-400 rounded-sm shadow-md" />
          </div>
        </div>

        {/* Info & Secondary details */}
        <div className="flex-1 min-w-0 flex flex-col justify-center px-1">
          <div className="flex items-center gap-1.5">
            <span className="text-[10px] font-mono uppercase tracking-wider text-amber-400/95 font-semibold flex items-center gap-1">
              <span className={`w-1.5 h-1.5 rounded-full ${shouldSpin ? 'bg-amber-400 animate-ping' : 'bg-white/30'}`} />
              33 RPM
            </span>
            <button
              type="button"
              onClick={cycleSkin}
              className="text-[9px] px-1.5 py-0.5 rounded-full bg-white/10 hover:bg-white/20 text-white/80 font-mono capitalize transition-all cursor-pointer border border-white/10"
              title="Cambia tipo vinile"
            >
              <Sparkles size={9} className="inline mr-1 text-cyan-300" />
              {skin}
            </button>
          </div>
          <h4 className="text-sm font-bold text-white truncate drop-shadow-sm mt-1">
            {track?.title || 'Giradischi pronto'}
          </h4>
          <p className="text-xs text-white/70 truncate">
            {track?.artist ? `${track.artist}` : 'Seleziona un album'}
          </p>
        </div>
      </div>

      {/* Playback Controls Footer */}
      <div className="relative z-10 flex items-center justify-between pt-1 border-t border-white/10 mt-1">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onPrevious();
            }}
            className="p-1.5 rounded-xl text-white/70 hover:text-white hover:bg-white/10 transition-all active:scale-95 cursor-pointer"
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
            className="p-2 rounded-xl bg-amber-500/90 hover:bg-amber-400 text-black shadow-md backdrop-blur-md transition-all active:scale-95 cursor-pointer"
            title={isPlaying ? 'Pausa' : 'Riproduci'}
          >
            {isPlaying ? (
              <Pause size={14} fill="currentColor" />
            ) : (
              <Play size={14} fill="currentColor" className="translate-x-0.5" />
            )}
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onNext();
            }}
            className="p-1.5 rounded-xl text-white/70 hover:text-white hover:bg-white/10 transition-all active:scale-95 cursor-pointer"
            title="Successiva"
          >
            <SkipForward size={15} />
          </button>
        </div>

        <div className="text-[10px] text-white/40 font-mono">
          Vinyl Master
        </div>
      </div>
    </div>
  );
};
