import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  Moon,
  MoreHorizontal,
  Settings,
  Sun,
  X,
} from 'lucide-react';
import { useLauncherDispatch, useLauncherState } from '@/context/LauncherStateContext';
import { setLauncherVisibility } from '@/services/tauriBridge';
import UniversalSearchBar from '@/components/search/UniversalSearchBar';
import { useAppleStyleSwitchStore } from '@/stores/useAppleStyleSwitchStore';

/**
 * Barra superiore Apple macOS 27 · iPadOS 27 · visionOS:
 * 3 zone bilanciate — Selettore Space a sinistra, Search Bar centrale,
 * azione testuale Modifica/Fine + menu popover `⋯` a destra.
 */
export const LauncherTopBar: React.FC = () => {
  const dispatch = useLauncherDispatch();
  const { editMode, lastNotice, persistError, spaces, activeSpaceId, theme } = useLauncherState();
  const colorMode = useAppleStyleSwitchStore((s) => s.colorMode);
  const setSwitch = useAppleStyleSwitchStore((s) => s.setSwitch);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuContainerRef = useRef<HTMLDivElement | null>(null);

  const activeSpace = spaces.find((s) => s.id === activeSpaceId);

  useEffect(() => {
    if (!menuOpen) return;

    const handlePointerDown = (e: MouseEvent) => {
      if (menuContainerRef.current && !menuContainerRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setMenuOpen(false);
      }
    };

    window.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      window.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [menuOpen]);

  const handleToggleEdit = () => {
    dispatch({ type: 'SET_EDIT_MODE', enabled: !editMode });
  };

  const handleClose = () => {
    setMenuOpen(false);
    void setLauncherVisibility(false);
  };

  const handleOpenSettings = () => {
    setMenuOpen(false);
    dispatch({ type: 'SET_THEME_MODAL_OPEN', open: true });
  };

  const isLightMode = colorMode === 'light';
  const handleToggleAppearance = () => {
    setSwitch('colorMode', isLightMode ? 'dark' : 'light');
  };

  return (
    <header className="relative z-30 flex w-full shrink-0 flex-col px-7 pb-2.5 pt-3 select-none">
      <div className="mx-auto flex w-full max-w-[1240px] items-center justify-between gap-4">
        {/* Sinistra: Identità Space + Notifiche */}
        <div className="flex shrink-0 items-center gap-2.5 min-w-[180px]">
          <button
            type="button"
            onClick={() => dispatch({ type: 'SET_SPACE_MODAL_OPEN', open: true })}
            className="lm-pill t-callout flex h-[34px] items-center gap-1.5 rounded-full px-3.5 text-[var(--ink-primary)] cursor-pointer"
            title="Spazi di Lavoro (Spaces)"
          >
            <span>{activeSpace?.name ?? 'Space'}</span>
            <ChevronDown size={12} className="opacity-55" />
          </button>

          {lastNotice && (
            <div
              role="status"
              aria-live="polite"
              style={{ background: 'var(--lg-ultrathin)', border: '0.5px solid var(--lg-rim)' }}
              className="t-footnote hidden xl:block rounded-full px-3 py-1 text-[var(--ink-secondary)] backdrop-blur-md"
            >
              {lastNotice}
            </div>
          )}

          {persistError && (
            <div
              role="alert"
              className="t-footnote rounded-full bg-red-500/18 border border-red-400/25 px-3 py-1 text-red-200"
            >
              {persistError}
            </div>
          )}
        </div>

        {/* Centro: Search Bar Universale centrata (⌘K / ⇧J JARVIS) */}
        <div className="w-full max-w-[440px] flex-1">
          <UniversalSearchBar />
        </div>

        {/* Destra: Modifica/Fine + Menu `⋯` stile macOS 27 / visionOS */}
        <div className="flex shrink-0 items-center justify-end gap-2 min-w-[180px]">
          <button
            type="button"
            onClick={handleToggleEdit}
            aria-pressed={editMode}
            aria-label={editMode ? 'Fine Modifica' : 'Modifica Griglia'}
            className={`t-headline flex h-[34px] items-center rounded-full px-3.5 transition-all cursor-pointer ${
              editMode
                ? 'bg-[#0a84ff] text-white shadow-[0_6px_18px_-4px_rgba(10,132,255,0.65)] active:scale-96'
                : 'lm-pill text-[var(--ink-primary)]'
            }`}
          >
            <span>{editMode ? 'Fine' : 'Modifica'}</span>
          </button>

          <div ref={menuContainerRef} className="relative">
            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              aria-label="Opzioni Launcher"
              title="Opzioni Launcher"
              className="lm-pill flex h-[34px] w-[34px] items-center justify-center rounded-full text-[var(--ink-primary)] cursor-pointer select-none"
            >
              <MoreHorizontal size={16} />
            </button>

            <div
              role="menu"
              aria-hidden={!menuOpen}
              style={{
                transitionTimingFunction: 'var(--ease-apple-spring)',
              }}
              className={`lg-popover absolute right-0 top-[calc(100%+8px)] z-50 w-52 p-1.5 origin-top-right transition-[opacity,transform] duration-180 ${
                menuOpen
                  ? 'opacity-100 scale-100 translate-y-0 pointer-events-auto'
                  : 'opacity-0 scale-95 -translate-y-1 pointer-events-none'
              }`}
            >
              <button
                type="button"
                role="menuitem"
                tabIndex={menuOpen ? 0 : -1}
                onClick={handleOpenSettings}
                className="t-callout flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[var(--ink-primary)] hover:bg-black/6 dark:hover:bg-white/12 transition-colors cursor-pointer"
              >
                <Settings size={14} className="opacity-75 shrink-0" />
                <span>Impostazioni & Temi</span>
              </button>

              <button
                type="button"
                role="menuitem"
                tabIndex={menuOpen ? 0 : -1}
                onClick={handleToggleAppearance}
                className="t-callout flex w-full items-center justify-between gap-2.5 rounded-xl px-3 py-2 text-left text-[var(--ink-primary)] hover:bg-black/6 dark:hover:bg-white/12 transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-2.5">
                  {isLightMode ? (
                    <Moon size={14} className="opacity-75 shrink-0" />
                  ) : (
                    <Sun size={14} className="opacity-75 shrink-0" />
                  )}
                  <span>{isLightMode ? 'Aspetto Scuro' : 'Aspetto Chiaro'}</span>
                </span>
              </button>

              {!theme.hideCloseXButton && (
                <>
                  <div className="my-1 h-px bg-[var(--lg-rim)] mx-2" />
                  <button
                    type="button"
                    role="menuitem"
                    tabIndex={menuOpen ? 0 : -1}
                    onClick={handleClose}
                    className="t-callout flex w-full items-center justify-between gap-2.5 rounded-xl px-3 py-2 text-left text-[var(--ink-primary)] hover:bg-white/12 transition-colors cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5">
                      <X size={14} className="opacity-75 shrink-0" />
                      <span>Chiudi Launcher</span>
                    </span>
                    <kbd className="t-caption text-[var(--ink-tertiary)]">Esc</kbd>
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </header>
  );
};

export default LauncherTopBar;
