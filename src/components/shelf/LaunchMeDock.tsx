import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Play, Pause, SkipBack, SkipForward, RotateCcw, Layers, Disc } from 'lucide-react';
import type { DockStyle, MediaTrackInfo } from '~types';
import { useLauncherDispatch, useLauncherState } from '@/context/LauncherStateContext';
import { useVisibilityPause } from '@/context/VisibilityPauseContext';
import {
  getMediaStatus,
  launchApp,
  mediaNextTrack,
  mediaPlayPause,
  mediaPreviousTrack,
} from '@/services/tauriBridge';
import { AppIcon } from '@/components/grid/AppIcon';
import { FolderIcon } from '@/components/folders/FolderIcon';
import { formatShortWeekday, getMessages, type LaunchMeLang } from '@/i18n/launchmeLocale';

interface LaunchMeDockProps {
  onOpenVinylStudio?: () => void;
}

const DOCK_STYLES_ORDER: readonly DockStyle[] = [
  'frosted',
  'obsidian',
  'sunset',
  'outline',
  'pods',
  'compact',
  'tahoe',
] as const;

const DOCK_CONTAINER_CLASSES: Record<DockStyle, string> = {
  frosted:
    'bg-white/14 backdrop-blur-2xl border border-white/25 shadow-[0_18px_48px_rgba(0,0,0,0.45)] px-3.5 py-2 rounded-[26px]',
  obsidian:
    'bg-neutral-950/80 backdrop-blur-2xl border border-white/15 shadow-[0_20px_54px_rgba(0,0,0,0.75)] px-3.5 py-2 rounded-[26px]',
  sunset:
    'bg-gradient-to-r from-rose-500/25 via-amber-500/20 to-indigo-500/25 backdrop-blur-2xl border border-rose-200/30 shadow-[0_18px_48px_rgba(244,63,94,0.22)] px-3.5 py-2 rounded-[26px]',
  outline:
    'bg-transparent backdrop-blur-xl border border-white/40 shadow-2xl px-3.5 py-2 rounded-[26px]',
  pods:
    'bg-transparent border border-transparent px-1 py-1 gap-2 rounded-[28px]',
  compact:
    'bg-black/52 backdrop-blur-2xl border border-white/18 shadow-2xl px-2.5 py-1.5 rounded-2xl',
  tahoe:
    'bg-sky-300/16 backdrop-blur-3xl border border-white/32 shadow-[0_20px_56px_rgba(14,165,233,0.22)] px-3.5 py-2 rounded-[28px]',
};

const FOCUS_DEFAULT_SECS = 25 * 60;

function formatTimerClock(totalSecs: number): string {
  const m = Math.floor(totalSecs / 60);
  const s = totalSecs % 60;
  return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
}

export const LaunchMeDock: React.FC<LaunchMeDockProps> = ({ onOpenVinylStudio }) => {
  const { apps, folders, theme, iconRevision } = useLauncherState();
  const dispatch = useLauncherDispatch();
  const { isAnimationPaused } = useVisibilityPause();

  const lang: LaunchMeLang = (theme.language as LaunchMeLang) || 'it';
  const msg = getMessages(lang);
  const activeDockStyle: DockStyle = theme.dockStyle || 'frosted';
  const isPods = activeDockStyle === 'pods';
  const isCompact = activeDockStyle === 'compact';

  const [track, setTrack] = useState<MediaTrackInfo | null>(null);
  const [focusRemaining, setFocusRemaining] = useState<number>(FOCUS_DEFAULT_SECS);
  const [focusRunning, setFocusRunning] = useState<boolean>(false);

  const appsMap = useMemo(() => new Map(apps.map((a) => [a.id, a])), [apps]);
  const favoriteApps = useMemo(
    () => apps.filter((a) => !a.isHidden).slice(0, 5),
    [apps],
  );
  const dockFolders = useMemo(() => folders.slice(0, 2), [folders]);

  const pollMedia = useCallback(async () => {
    try {
      const status = await getMediaStatus();
      if (status) {
        setTrack(status);
      }
    } catch (err) {
      console.warn('[LaunchMeDock] Media status poll fallito:', err);
    }
  }, []);

  useEffect(() => {
    if (isAnimationPaused) return;
    void pollMedia();
    const id = window.setInterval(() => {
      void pollMedia();
    }, 3500);
    return () => window.clearInterval(id);
  }, [isAnimationPaused, pollMedia]);

  useEffect(() => {
    if (!focusRunning || isAnimationPaused) return;
    const id = window.setInterval(() => {
      setFocusRemaining((prev) => {
        if (prev <= 1) {
          setFocusRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [focusRunning, isAnimationPaused]);

  const handleCycleDockStyle = () => {
    const idx = DOCK_STYLES_ORDER.indexOf(activeDockStyle);
    const next = DOCK_STYLES_ORDER[(idx + 1) % DOCK_STYLES_ORDER.length] ?? 'frosted';
    dispatch({ type: 'UPDATE_THEME', patch: { dockStyle: next } });
  };

  const handleTogglePlay = async (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await mediaPlayPause();
      void pollMedia();
    } catch (err) {
      console.error('[LaunchMeDock] Play/Pause fallito:', err);
    }
  };

  const handlePrev = async (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await mediaPreviousTrack();
      void pollMedia();
    } catch (err) {
      console.error('[LaunchMeDock] Prev track fallito:', err);
    }
  };

  const handleNext = async (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await mediaNextTrack();
      void pollMedia();
    } catch (err) {
      console.error('[LaunchMeDock] Next track fallito:', err);
    }
  };

  const now = new Date();
  const isPlaying = track?.state === 'playing';
  const progressPercent =
    track && track.durationSecs > 0
      ? Math.min(100, (track.positionSecs / track.durationSecs) * 100)
      : 35;

  const podClass = isPods
    ? 'bg-black/45 backdrop-blur-2xl border border-white/18 rounded-2xl px-2.5 py-1.5 shadow-xl'
    : '';
  const iconSize = isCompact ? 38 : 44;

  return (
    <div
      data-launchme-dock="true"
      className={`ios27-specular-rim relative flex items-center max-w-[calc(100vw-24px)] overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden select-none transition-all duration-300 ${
        isPods ? 'gap-2' : isCompact ? 'gap-1.5' : 'gap-2.5'
      } ${DOCK_CONTAINER_CLASSES[activeDockStyle]}`}
    >
      {/* 1. Favorite Mac Apps + Dock 3x3 Folders */}
      <div className={`flex items-center ${isCompact ? 'gap-1.5' : 'gap-2.5'} ${podClass}`}>
        {favoriteApps.map((app, index) => (
          <button
            key={app.id}
            type="button"
            onClick={() => void launchApp(app.path)}
            title={app.name}
            className="group relative flex flex-col items-center justify-center transition-transform duration-150 hover:-translate-y-1 active:scale-90 cursor-pointer"
          >
            <div style={{ width: iconSize, height: iconSize }} className="flex items-center justify-center">
              <AppIcon
                id={app.id}
                name={app.name}
                iconCachePath={app.iconCachePath}
                customIconPath={app.customIconPath}
                removeIconBg={app.removeIconBg}
                sizePx={iconSize}
                iconRevision={iconRevision}
                iconAppearance={theme.iconAppearance}
                disableGlassOnIconsForGpu={theme.disableGlassOnIconsForGpu}
                glassTintColorHex={theme.glassTintColorHex}
              />
            </div>
            {(app.lastLaunchedAt !== undefined || index === 0) && (
              <span className="w-1 h-1 rounded-full bg-white/85 mt-0.5 shadow-[0_0_4px_#fff]" />
            )}
          </button>
        ))}

        {dockFolders.map((folder) => (
          <button
            key={folder.id}
            type="button"
            onClick={() => dispatch({ type: 'OPEN_FOLDER', folderId: folder.id })}
            title={folder.name}
            className="relative flex flex-col items-center justify-center transition-transform duration-150 hover:-translate-y-1 active:scale-90 cursor-pointer"
          >
            <FolderIcon
              folder={folder}
              appsMap={appsMap}
              sizePx={iconSize}
              iconRevision={iconRevision}
              iconAppearance={theme.iconAppearance}
              glassTintColorHex={theme.glassTintColorHex}
            />
          </button>
        ))}
      </div>

      {!isPods && <div className="w-px h-8 bg-white/15 shrink-0" />}

      {/* 2. Inline Mini Music Player (opens Vinyl Studio on artwork click) */}
      <div
        className={`flex items-center gap-2 px-2.5 py-1.5 rounded-2xl bg-black/28 border border-white/12 shrink-0 ${
          isCompact ? 'min-w-[155px]' : 'min-w-[175px]'
        } ${isPods ? 'backdrop-blur-2xl shadow-xl' : ''}`}
      >
        <button
          type="button"
          onClick={() => onOpenVinylStudio?.()}
          title="Apri Vinyl Turntable Studio"
          className="relative w-9 h-9 rounded-xl overflow-hidden bg-white/10 border border-white/20 shrink-0 hover:scale-105 active:scale-95 transition-transform cursor-pointer flex items-center justify-center"
        >
          {track?.artworkUrl ? (
            <img src={track.artworkUrl} alt={track.album} className="w-full h-full object-cover" />
          ) : (
            <Disc size={18} className="text-white/80" />
          )}
        </button>

        <div className="flex flex-col min-w-0 flex-1 max-w-[105px]">
          <button
            type="button"
            onClick={() => onOpenVinylStudio?.()}
            className="text-left cursor-pointer"
          >
            <p className="text-[11px] font-bold text-white truncate leading-tight">
              {track?.title || msg.noTrack}
            </p>
            <p className="text-[9.5px] text-white/60 truncate leading-tight">
              {track?.artist || msg.noPlayer}
            </p>
          </button>
          <div className="w-full h-[2.5px] bg-white/15 rounded-full overflow-hidden mt-1">
            <div
              className="h-full bg-white/90 rounded-full transition-all duration-300"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={handlePrev}
            className="p-1 text-white/75 hover:text-white active:scale-90 transition-all cursor-pointer"
            title="Previous"
          >
            <SkipBack size={13} fill="currentColor" />
          </button>
          <button
            type="button"
            onClick={handleTogglePlay}
            className="p-1 text-white hover:text-white/90 active:scale-90 transition-all cursor-pointer"
            title={isPlaying ? 'Pause' : 'Play'}
          >
            {isPlaying ? <Pause size={14} fill="currentColor" /> : <Play size={14} fill="currentColor" />}
          </button>
          <button
            type="button"
            onClick={handleNext}
            className="p-1 text-white/75 hover:text-white active:scale-90 transition-all cursor-pointer"
            title="Next"
          >
            <SkipForward size={13} fill="currentColor" />
          </button>
        </div>
      </div>

      {/* 3. Compact Date Tile */}
      <div
        className={`flex flex-col items-center justify-center w-11 h-11 rounded-2xl bg-black/30 border border-white/14 shrink-0 ${
          isPods ? 'backdrop-blur-2xl shadow-xl' : ''
        }`}
      >
        <span className="text-[9.5px] font-bold uppercase text-rose-400 leading-none tracking-wide">
          {formatShortWeekday(now, lang)}
        </span>
        <span className="text-lg font-black text-white leading-tight tabular-nums">
          {now.getDate()}
        </span>
      </div>

      {/* 4. Interactive Focus Timer Capsule */}
      <div
        className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-2xl bg-black/30 border transition-colors ${
          focusRunning ? 'border-amber-400/50 text-amber-300' : 'border-white/14 text-white/90'
        } ${isPods ? 'backdrop-blur-2xl shadow-xl' : ''}`}
      >
        <button
          type="button"
          onClick={() => setFocusRunning((prev) => !prev)}
          className="flex items-center gap-2 cursor-pointer active:scale-95 transition-transform"
          title={focusRunning ? msg.focusActive : msg.focusReady}
        >
          <span
            className={`w-2 h-2 rounded-full ${
              focusRunning ? 'bg-amber-400 animate-pulse' : 'bg-emerald-400/80'
            }`}
          />
          <div className="flex flex-col items-start leading-tight">
            <span className="text-[11px] font-bold tabular-nums">
              {formatTimerClock(focusRemaining)}
            </span>
            <span className="text-[9px] text-white/55 font-medium">
              {focusRunning ? msg.focusActive : msg.focusReady}
            </span>
          </div>
        </button>

        {focusRemaining !== FOCUS_DEFAULT_SECS && (
          <button
            type="button"
            onClick={() => {
              setFocusRunning(false);
              setFocusRemaining(FOCUS_DEFAULT_SECS);
            }}
            title="Reset Timer"
            className="p-1 rounded-full text-white/50 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <RotateCcw size={11} />
          </button>
        )}
      </div>

      {/* 5. 1-Click Dock Style Cycler (7 Presets) */}
      <button
        type="button"
        onClick={handleCycleDockStyle}
        title={`Dock: ${activeDockStyle} (clicca per cambiare stile)`}
        aria-label={`Dock style: ${activeDockStyle}`}
        className={`flex items-center gap-1.5 h-9 px-2.5 rounded-2xl bg-white/10 hover:bg-white/20 border border-white/18 text-[10px] font-semibold text-white/85 hover:text-white transition-all active:scale-90 cursor-pointer shrink-0 ${
          isPods ? 'backdrop-blur-2xl shadow-xl' : ''
        }`}
      >
        <Layers size={13} />
        <span className="capitalize hidden sm:inline">{activeDockStyle}</span>
      </button>
    </div>
  );
};

export default LaunchMeDock;
