import React, { useEffect, useMemo, useState } from 'react';
import { Play, Pause, SkipBack, SkipForward, RotateCcw, Disc } from 'lucide-react';
import { useShellSharedStore } from '@/stores/useShellSharedStore';
import { useAppleStyleSwitchStore } from '@/stores/useAppleStyleSwitchStore';
import { useVisibilityPause } from '@/context/VisibilityPauseContext';
import {
  launchApp,
  mediaNextTrack,
  mediaPlayPause,
  mediaPreviousTrack,
  setLauncherVisibility,
} from '@/services/tauriBridge';
import { retainMediaSubscription, useSystemMediaStore } from '@/stores/useSystemMediaStore';
import { AppIcon } from '@/components/grid/AppIcon';
import { FolderIcon } from '@/components/folders/FolderIcon';
import { formatShortWeekday, getMessages, type LaunchMeLang } from '@/i18n/launchmeLocale';

interface LaunchMeDockProps {
  onOpenVinylStudio?: () => void;
}

const DOCK_CONTAINER_CLASS =
  'lg-dock px-3 py-2 flex items-center gap-2.5';

const FOCUS_DEFAULT_SECS = 25 * 60;

function formatTimerClock(totalSecs: number): string {
  const m = Math.floor(totalSecs / 60);
  const s = totalSecs % 60;
  return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
}

export const LaunchMeDock: React.FC<LaunchMeDockProps> = ({ onOpenVinylStudio }) => {
  const apps = useShellSharedStore((s) => s.apps);
  const folders = useShellSharedStore((s) => s.folders);
  const theme = useShellSharedStore((s) => s.theme);
  const iconRevision = useShellSharedStore((s) => s.iconRevision);
  const { isAnimationPaused } = useVisibilityPause();

  const lang: LaunchMeLang = (theme.language as LaunchMeLang) || 'it';
  const msg = getMessages(lang);
  const dockWidgetMode = useAppleStyleSwitchStore((s) => s.dockWidgetMode);
  const isPods = dockWidgetMode === 'floating_capsules';
  const isCompact = false;
  const showUtilities = Boolean(theme.dockShowUtilities);

  const track = useSystemMediaStore((s) => s.mediaInfo);
  const refreshMedia = useSystemMediaStore((s) => s.refreshNow);
  const [focusRemaining, setFocusRemaining] = useState<number>(FOCUS_DEFAULT_SECS);
  const [focusRunning, setFocusRunning] = useState<boolean>(false);

  const appsMap = useMemo(() => new Map(apps.map((a) => [a.id, a])), [apps]);
  const favoriteApps = useMemo(
    () => apps.filter((a) => !a.isHidden).slice(0, 5),
    [apps],
  );
  const dockFolders = useMemo(() => folders.slice(0, 2), [folders]);

  useEffect(() => {
    if (!showUtilities || isAnimationPaused) return;
    return retainMediaSubscription();
  }, [showUtilities, isAnimationPaused]);

  useEffect(() => {
    if (!showUtilities || !focusRunning || isAnimationPaused) return;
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
  }, [showUtilities, focusRunning, isAnimationPaused]);

  const handleTogglePlay = async (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await mediaPlayPause();
      void refreshMedia();
    } catch (err) {
      console.error('[LaunchMeDock] Play/Pause fallito:', err);
    }
  };

  const handlePrev = async (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await mediaPreviousTrack();
      void refreshMedia();
    } catch (err) {
      console.error('[LaunchMeDock] Prev track fallito:', err);
    }
  };

  const handleNext = async (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await mediaNextTrack();
      void refreshMedia();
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

  const podClass = isPods ? 'lg-dock px-3 py-2' : '';
  const iconSize = isCompact ? 40 : 48;

  return (
    <div
      data-launchme-dock="true"
      className={`relative flex items-center max-w-[calc(100vw-24px)] overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden select-none transition-transform duration-300 ${
        isPods ? 'flex items-center gap-2.5' : DOCK_CONTAINER_CLASS
      }`}
    >
      {/* 1. Favorite Mac Apps + Dock 3x3 Folders */}
      <div className={`flex items-center ${isCompact ? 'gap-2' : 'gap-2.5'} ${podClass}`}>
        {favoriteApps.map((app, index) => (
          <button
            key={app.id}
            type="button"
            onClick={() => void launchApp(app.path)}
            title={app.name}
            style={{ transitionTimingFunction: 'var(--ease-apple-spring)' }}
            className="group relative flex flex-col items-center justify-center transition-transform duration-180 hover:-translate-y-1.5 hover:scale-[1.08] active:scale-96 cursor-pointer"
          >
            <div
              style={{ width: iconSize, height: iconSize }}
              className="flex items-center justify-center drop-shadow-[0_6px_14px_rgba(0,0,0,0.32)]"
            >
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
              <span className="w-1 h-1 rounded-full bg-[var(--ink-primary)] opacity-85 mt-1" />
            )}
          </button>
        ))}

        {dockFolders.length > 0 && !isPods && (
          <div className="w-px h-7 bg-[var(--lg-rim)] mx-1 shrink-0 self-center" />
        )}

        {dockFolders.map((folder) => (
          <button
            key={folder.id}
            type="button"
            onClick={() => void setLauncherVisibility(true)}
            title={folder.name}
            style={{ transitionTimingFunction: 'var(--ease-apple-spring)' }}
            className="relative flex flex-col items-center justify-center transition-transform duration-180 hover:-translate-y-1.5 hover:scale-[1.08] active:scale-96 cursor-pointer"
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

      {showUtilities && (
        <>
          {!isPods && <div className="w-px h-8 bg-[var(--lg-rim)] mx-0.5 shrink-0" />}

          {/* 2. Inline Mini Music Player (opens Vinyl Studio on artwork click) */}
          <div
            style={{
              background: 'var(--lg-ultrathin)',
              border: '0.5px solid var(--lg-rim)',
            }}
            className={`flex items-center gap-2 px-2.5 py-1.5 rounded-[18px] shrink-0 ${
              isCompact ? 'min-w-[155px]' : 'min-w-[175px]'
            } ${isPods ? 'lg-dock' : ''}`}
          >
            <button
              type="button"
              onClick={() => onOpenVinylStudio?.()}
              title="Apri Vinyl Turntable Studio"
              style={{ border: '0.5px solid var(--lg-rim)' }}
              className="relative w-9 h-9 rounded-xl overflow-hidden bg-white/10 shrink-0 hover:scale-105 active:scale-95 transition-transform cursor-pointer flex items-center justify-center"
            >
              {track?.artworkUrl ? (
                <img src={track.artworkUrl} alt={track.album} className="w-full h-full object-cover" />
              ) : (
                <Disc size={18} className="text-[var(--ink-secondary)]" />
              )}
            </button>

            <div className="flex flex-col min-w-0 flex-1 max-w-[105px]">
              <button
                type="button"
                onClick={() => onOpenVinylStudio?.()}
                className="text-left cursor-pointer"
              >
                <p className="t-footnote font-semibold text-[var(--ink-primary)] truncate leading-tight">
                  {track?.title || msg.noTrack}
                </p>
                <p className="t-caption text-[var(--ink-secondary)] truncate leading-tight">
                  {track?.artist || msg.noPlayer}
                </p>
              </button>
              <div className="w-full h-[2.5px] bg-white/15 rounded-full overflow-hidden mt-1">
                <div
                  className="h-full bg-[var(--ink-primary)] rounded-full transition-all duration-300"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={handlePrev}
                className="p-1 text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] active:scale-90 transition-all cursor-pointer"
                title="Previous"
              >
                <SkipBack size={13} fill="currentColor" />
              </button>
              <button
                type="button"
                onClick={handleTogglePlay}
                className="p-1 text-[var(--ink-primary)] active:scale-90 transition-all cursor-pointer"
                title={isPlaying ? 'Pause' : 'Play'}
              >
                {isPlaying ? <Pause size={14} fill="currentColor" /> : <Play size={14} fill="currentColor" />}
              </button>
              <button
                type="button"
                onClick={handleNext}
                className="p-1 text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] active:scale-90 transition-all cursor-pointer"
                title="Next"
              >
                <SkipForward size={13} fill="currentColor" />
              </button>
            </div>
          </div>

          {/* 3. Compact Date Tile */}
          <div
            style={{
              background: 'var(--lg-ultrathin)',
              border: '0.5px solid var(--lg-rim)',
            }}
            className={`flex flex-col items-center justify-center w-11 h-11 rounded-[18px] shrink-0 ${
              isPods ? 'lg-dock' : ''
            }`}
          >
            <span className="text-[9.5px] font-bold uppercase text-rose-400 leading-none tracking-wide">
              {formatShortWeekday(now, lang)}
            </span>
            <span className="ios27-tabular text-lg font-bold text-[var(--ink-primary)] leading-tight">
              {now.getDate()}
            </span>
          </div>

          {/* 4. Interactive Focus Timer Capsule */}
          <div
            style={{
              background: 'var(--lg-ultrathin)',
              border: focusRunning ? '0.5px solid rgba(255, 159, 10, 0.55)' : '0.5px solid var(--lg-rim)',
            }}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-[18px] transition-colors ${
              focusRunning ? 'text-amber-300' : 'text-[var(--ink-primary)]'
            } ${isPods ? 'lg-dock' : ''}`}
          >
            <button
              type="button"
              onClick={() => setFocusRunning((prev) => !prev)}
              className="flex items-center gap-2 cursor-pointer active:scale-95 transition-transform"
              title={focusRunning ? msg.focusActive : msg.focusReady}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  focusRunning ? 'bg-amber-400 animate-pulse' : 'bg-emerald-400/85'
                }`}
              />
              <div className="flex flex-col items-start leading-tight">
                <span className="t-footnote ios27-tabular font-semibold">
                  {formatTimerClock(focusRemaining)}
                </span>
                <span className="text-[9px] text-[var(--ink-secondary)] font-medium">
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
                className="p-1 rounded-full text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:bg-white/10 transition-colors cursor-pointer"
              >
                <RotateCcw size={11} />
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
};

export default LaunchMeDock;
