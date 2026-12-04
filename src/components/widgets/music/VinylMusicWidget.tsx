import { useState, type FC } from 'react';
import { Play, Pause, SkipBack, SkipForward, Disc } from 'lucide-react';
import type { MediaTrackInfo, WidgetSize } from '~types';
import { useVisibilityPause } from '@/context/VisibilityPauseContext';
import { useLauncherState } from '@/context/LauncherStateContext';
import { getMessages, type LaunchMeLang } from '@/i18n/launchmeLocale';
import { useSystemMediaStore } from '@/stores/useSystemMediaStore';
import { useInterpolatedPlayback } from '@/hooks/useInterpolatedPlayback';

type VinylSkin = 'white' | 'splatter' | 'classic';

interface VinylMusicWidgetProps {
  track: MediaTrackInfo | null;
  isPlaying: boolean;
  size?: WidgetSize;
  defaultSkin?: VinylSkin;
  onPlayPause: () => void;
  onNext: () => void;
  onPrevious: () => void;
}

export const VinylMusicWidget: FC<VinylMusicWidgetProps> = ({
  track,
  isPlaying,
  size = '2x2',
  defaultSkin = 'white',
  onPlayPause,
  onNext,
  onPrevious,
}) => {
  const { isAnimationPaused } = useVisibilityPause();
  const { theme } = useLauncherState();
  const syncedAtClientMs = useSystemMediaStore((s) => s.syncedAtClientMs);
  const lang: LaunchMeLang = (theme.language as LaunchMeLang) || 'it';
  const msg = getMessages(lang);
  const [skin, setSkin] = useState<VinylSkin>(defaultSkin);
  const shouldSpin = isPlaying && !isAnimationPaused;

  const playback = useInterpolatedPlayback({
    basePositionSecs: track?.positionSecs ?? 0,
    durationSecs: track?.durationSecs ?? 0,
    isPlaying: shouldSpin,
    syncedAtClientMs,
    intervalMs: 250,
  });

  const progressPercent = Math.round(playback.progress * 1000) / 10;
  const posLabel = playback.elapsedText;
  const durLabel = playback.durationText;

  const cycleSkin = (e: React.MouseEvent) => {
    e.stopPropagation();
    const skins: VinylSkin[] = ['white', 'splatter', 'classic'];
    setSkin((prev) => {
      const nextIdx = (skins.indexOf(prev) + 1) % skins.length;
      return skins[nextIdx] ?? 'white';
    });
  };

  const getVinylBackground = () => {
    if (skin === 'splatter') {
      return `
        radial-gradient(circle at 28% 32%, rgba(56,189,248,0.68) 0%, transparent 26%),
        radial-gradient(circle at 74% 68%, rgba(125,211,252,0.72) 0%, transparent 28%),
        radial-gradient(circle at 65% 24%, rgba(14,165,233,0.52) 0%, transparent 22%),
        repeating-radial-gradient(circle at 50% 50%, rgba(255,255,255,0.95) 0px, rgba(224,242,254,0.88) 2px, rgba(241,245,249,0.94) 3.5px)
      `;
    }
    if (skin === 'white') {
      return `
        repeating-radial-gradient(circle at 50% 50%, rgba(255,255,255,0.98) 0px, rgba(241,245,249,0.94) 2px, rgba(226,232,240,0.96) 3.5px),
        radial-gradient(circle at 50% 50%, #ffffff 0%, #f1f5f9 55%, #dde3ec 100%)
      `;
    }
    return `
      repeating-radial-gradient(circle at 50% 50%, #14151a 0px, #0b0c0f 2px, #1c1d24 3.5px),
      conic-gradient(from 0deg, #090a0d 0deg, #222530 45deg, #090a0d 90deg, #1b1e28 180deg, #252834 235deg, #090a0d 360deg)
    `;
  };

  const isLightFrosted = skin === 'white' || skin === 'splatter';
  const isHorizontal = size === '2x1';
  const isSmall = size === '1x1';
  const titleText = track?.title || msg.noTrack;
  const artistText = track?.artist || msg.noPlayer;

  // Layout dedicato 1x1: disco intero non tagliato + ombre reali + click Play/Pause (#12 / #3.1)
  if (isSmall) {
    return (
      <div
        className={`relative w-full h-full flex flex-col items-center justify-between p-2.5 rounded-3xl backdrop-blur-2xl shadow-2xl overflow-hidden select-none ${
          isLightFrosted
            ? 'bg-[#e6e9ef]/85 border border-white/65 text-neutral-900'
            : 'bg-neutral-950/78 border border-white/18 text-white'
        }`}
      >
        <div className="relative flex-1 w-full flex items-center justify-center min-h-0">
          <button
            type="button"
            onClick={cycleSkin}
            className="relative w-20 h-20 aspect-square shrink-0 flex items-center justify-center cursor-pointer active:scale-95 transition-transform"
            title="Clicca per cambiare finitura (White / Splatter / Classic)"
          >
            <div
              className={`relative w-full h-full rounded-full border flex items-center justify-center overflow-hidden ${
                skin === 'classic'
                  ? 'border-neutral-800 shadow-[0_12px_22px_rgba(0,0,0,0.75)]'
                  : 'border-white/80 shadow-[0_12px_22px_rgba(15,23,42,0.28)]'
              }`}
              style={{
                animation: 'spin 3.2s linear infinite',
                animationPlayState: shouldSpin ? 'running' : 'paused',
                willChange: 'transform',
                transform: 'translateZ(0)',
                background: getVinylBackground(),
              }}
            >
              <div
                className="absolute inset-0 rounded-full pointer-events-none"
                style={{
                  background:
                    'conic-gradient(from 35deg, transparent 0deg, rgba(255,255,255,0.45) 45deg, transparent 95deg, transparent 190deg, rgba(255,255,255,0.35) 235deg, transparent 285deg)',
                }}
              />
              <div className="relative w-7 h-7 rounded-full overflow-hidden border border-black/20 flex items-center justify-center bg-neutral-900">
                {track?.artworkUrl ? (
                  <img src={track.artworkUrl} alt={track.album} className="w-full h-full object-cover" />
                ) : (
                  <Disc size={12} className="text-white/70" />
                )}
              </div>
            </div>
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onPlayPause();
            }}
            aria-label={isPlaying ? 'Pausa' : 'Riproduci'}
            className="absolute bottom-0 right-0 w-7 h-7 rounded-full bg-black/70 text-white border border-white/25 flex items-center justify-center shadow-lg hover:scale-105 cursor-pointer"
          >
            {isPlaying ? <Pause size={12} fill="currentColor" /> : <Play size={12} fill="currentColor" className="ml-0.5" />}
          </button>
        </div>
        <div className="w-full text-center min-w-0 pt-0.5">
          <p className="text-[10.5px] font-bold truncate leading-tight">{titleText}</p>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`relative w-full h-full flex flex-col justify-between p-4 rounded-3xl backdrop-blur-2xl shadow-2xl overflow-hidden select-none group transition-colors duration-300 [contain:layout_paint] ${
        isLightFrosted
          ? 'bg-[#e6e9ef]/82 border border-white/65 text-neutral-900'
          : 'bg-neutral-950/75 border border-white/18 text-white'
      }`}
    >
      {/* Subtle diagonal frosted prismatic sheen matching LaunchMe */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background: isLightFrosted
            ? 'linear-gradient(125deg, rgba(255,255,255,0.42) 0%, transparent 45%, rgba(255,255,255,0.22) 82%, transparent 100%)'
            : 'linear-gradient(135deg, rgba(255,255,255,0.08) 0%, transparent 55%)',
        }}
      />

      {isHorizontal ? (
        /* ── LAUNCHME 2x1 HORIZONTAL SPLATTER / VINYL BENTO ── */
        <>
          <div className="relative z-10 flex items-center gap-4 flex-1 min-h-0">
            <button
              type="button"
              onClick={cycleSkin}
              className="relative w-24 h-24 shrink-0 flex items-center justify-center cursor-pointer active:scale-95 transition-transform"
              title="Clicca per cambiare finitura (White / Splatter / Classic)"
            >
              <div
                className={`relative w-full h-full rounded-full border flex items-center justify-center overflow-hidden ${
                  skin === 'classic'
                    ? 'border-neutral-800 shadow-[0_8px_22px_rgba(0,0,0,0.65)]'
                    : 'border-white/70 shadow-[0_8px_22px_rgba(15,23,42,0.18)]'
                }`}
                style={{
                  animation: 'spin 3.2s linear infinite',
                  animationPlayState: shouldSpin ? 'running' : 'paused',
                  willChange: 'transform',
                  transform: 'translateZ(0)',
                  background: getVinylBackground(),
                }}
              >
                <div className="relative w-9 h-9 rounded-full overflow-hidden border border-black/15 shadow-sm flex items-center justify-center bg-neutral-900">
                  {track?.artworkUrl ? (
                    <img src={track.artworkUrl} alt={track.album} className="w-full h-full object-cover" />
                  ) : (
                    <Disc size={16} className="text-white/70" />
                  )}
                  <span className="absolute w-1.5 h-1.5 rounded-full bg-neutral-900 border border-white/50" />
                </div>
              </div>
            </button>

            <div className="flex-1 w-full min-w-0 flex flex-col items-center text-center justify-center gap-2">
              <div className="w-full min-w-0">
                <h4 className="w-full text-xs font-semibold leading-tight line-clamp-2 tracking-tight">{titleText}</h4>
                <p className={`w-full text-[11px] font-medium truncate ${isLightFrosted ? 'text-neutral-600' : 'text-white/60'}`}>
                  {artistText}
                </p>
              </div>
              <div className="flex items-center justify-center gap-5 pt-0.5">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onPrevious();
                  }}
                  className={`p-1 transition-transform active:scale-90 cursor-pointer ${
                    isLightFrosted ? 'text-neutral-900 hover:text-black' : 'text-white/85 hover:text-white'
                  }`}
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
                  className={`p-1 transition-transform active:scale-90 cursor-pointer ${
                    isLightFrosted ? 'text-neutral-900 hover:text-black' : 'text-white hover:text-white/90'
                  }`}
                  title={isPlaying ? 'Pause' : 'Play'}
                >
                  {isPlaying ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" />}
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onNext();
                  }}
                  className={`p-1 transition-transform active:scale-90 cursor-pointer ${
                    isLightFrosted ? 'text-neutral-900 hover:text-black' : 'text-white/85 hover:text-white'
                  }`}
                  title="Next"
                >
                  <SkipForward size={16} fill="currentColor" />
                </button>
              </div>
            </div>
          </div>

          <div className="relative z-10 w-full pt-1.5">
            <div className="flex justify-between text-[10px] font-semibold tabular-nums mb-1 opacity-70">
              <span>{posLabel}</span>
              <span>{durLabel}</span>
            </div>
            <div className={`w-full h-1 rounded-full overflow-hidden ${isLightFrosted ? 'bg-black/15' : 'bg-white/20'}`}>
              <div
                className={`h-full rounded-full transition-all duration-300 ${isLightFrosted ? 'bg-neutral-900' : 'bg-white'}`}
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          </div>
        </>
      ) : (
        /* ── LAUNCHME VERTICAL / 2x2 FROSTED WHITE VINYL BENTO ── */
        <>
          <div className="relative z-10 flex-1 flex items-center justify-center min-h-0 min-w-0">
            <button
              type="button"
              onClick={cycleSkin}
              className={`relative aspect-square shrink-0 flex items-center justify-center cursor-pointer active:scale-95 transition-transform ${
                size === '1x2' ? 'w-24 sm:w-32 max-w-full' : 'w-32 sm:w-36 max-w-full'
              }`}
              title="Clicca per cambiare vinile (White / Splatter / Classic)"
            >
              {/* Ombra profonda realistica del piatto (#12) */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-1 rounded-full bg-black/45 blur-md translate-y-2"
              />
              <div
                className={`relative w-full h-full rounded-full border flex items-center justify-center overflow-hidden ${
                  skin === 'classic'
                    ? 'border-neutral-800 shadow-[0_14px_30px_rgba(0,0,0,0.75)]'
                    : 'border-white/75 shadow-[0_14px_30px_rgba(15,23,42,0.28)]'
                }`}
                style={{
                  animation: 'spin 3.2s linear infinite',
                  animationPlayState: shouldSpin ? 'running' : 'paused',
                  willChange: 'transform',
                  transform: 'translateZ(0)',
                  background: getVinylBackground(),
                }}
              >
                <div
                  className="absolute inset-0 rounded-full pointer-events-none"
                  style={{
                    background:
                      'conic-gradient(from 35deg, transparent 0deg, rgba(255,255,255,0.48) 45deg, transparent 95deg, transparent 190deg, rgba(255,255,255,0.38) 235deg, transparent 285deg)',
                  }}
                />
                <div className="relative w-12 h-12 rounded-full overflow-hidden border border-black/20 shadow-md flex items-center justify-center bg-neutral-900">
                  {track?.artworkUrl ? (
                    <img src={track.artworkUrl} alt={track.album} className="w-full h-full object-cover" />
                  ) : (
                    <Disc size={18} className="text-white/70" />
                  )}
                  <span className="absolute w-2 h-2 rounded-full bg-neutral-900 border border-white/60" />
                </div>
              </div>
              {/* Braccio/Puntina stilizzato (#12) */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -right-1 top-1 origin-top-right transition-transform duration-500"
                style={{ transform: shouldSpin ? 'rotate(18deg)' : 'rotate(2deg)' }}
              >
                <div className="w-3 h-3 rounded-full bg-neutral-300 border border-black/30 shadow" />
                <div className="mx-auto w-0.5 h-12 bg-gradient-to-b from-neutral-300 to-neutral-500 rounded-full" />
              </div>
            </button>
          </div>

          <div className="relative z-10 w-full min-w-0 flex flex-col items-center text-center gap-1.5 pt-1">
            <div className="w-full min-w-0">
              <h4 className="w-full text-xs font-semibold leading-tight line-clamp-2 tracking-tight">{titleText}</h4>
              <p className={`w-full text-[11px] font-medium truncate ${isLightFrosted ? 'text-neutral-600' : 'text-white/60'}`}>
                {artistText}
              </p>
            </div>

            <div className="w-full">
              <div className="flex justify-between text-[10px] font-semibold tabular-nums mb-1 opacity-70">
                <span>{posLabel}</span>
                <span>{durLabel}</span>
              </div>
              <div className={`w-full h-1 rounded-full overflow-hidden ${isLightFrosted ? 'bg-black/15' : 'bg-white/20'}`}>
                <div
                  className={`h-full rounded-full transition-all duration-300 ${isLightFrosted ? 'bg-neutral-900' : 'bg-white'}`}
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
                className={`p-1 transition-transform active:scale-90 cursor-pointer ${
                  isLightFrosted ? 'text-neutral-900 hover:text-black' : 'text-white/85 hover:text-white'
                }`}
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
                className={`p-1 transition-transform active:scale-90 cursor-pointer ${
                  isLightFrosted ? 'text-neutral-900 hover:text-black' : 'text-white hover:text-white/90'
                }`}
                title={isPlaying ? 'Pause' : 'Play'}
              >
                {isPlaying ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" />}
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onNext();
                }}
                className={`p-1 transition-transform active:scale-90 cursor-pointer ${
                  isLightFrosted ? 'text-neutral-900 hover:text-black' : 'text-white/85 hover:text-white'
                }`}
                title="Next"
              >
                <SkipForward size={16} fill="currentColor" />
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
