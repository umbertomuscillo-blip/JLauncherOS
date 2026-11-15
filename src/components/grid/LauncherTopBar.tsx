import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  Edit3,
  FolderPlus,
  GitBranch,
  Layers,
  LayoutGrid,
  MoreHorizontal,
  Palette,
  Sparkles,
  X,
  Zap,
} from 'lucide-react';
import { useLauncherDispatch, useLauncherState } from '@/context/LauncherStateContext';
import { useIPCBridge } from '@/context/IPCBridgeContext';
import { setLauncherVisibility } from '@/services/tauriBridge';
import UniversalSearchBar from '@/components/search/UniversalSearchBar';

/**
 * Barra superiore del launcher.
 *
 * Regola: un solo materiale e un solo accento. I controlli sono pillole
 * neutre che condividono il materiale del contenitore; il colore è riservato
 * allo stato (edit mode), non alla decorazione. Ogni pillola aveva il proprio
 * colore e il proprio backdrop-blur: nove sfocature annidate costavano GPU
 * e facevano sembrare la barra un kit di componenti.
 */
export const LauncherTopBar: React.FC = () => {
  const dispatch = useLauncherDispatch();
  const { call } = useIPCBridge();
  const { editMode, theme, lastNotice, persistError, spaces, activeSpaceId } = useLauncherState();

  const activeSpace = spaces.find((s) => s.id === activeSpaceId);
  const [toolsOpen, setToolsOpen] = useState(false);
  const toolsMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!toolsOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (toolsMenuRef.current && !toolsMenuRef.current.contains(e.target as Node)) {
        setToolsOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setToolsOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [toolsOpen]);

  const handleToggleEdit = () => {
    dispatch({ type: 'SET_EDIT_MODE', enabled: !editMode });
  };

  const handleToggleCategories = () => {
    dispatch({ type: 'TOGGLE_CATEGORIES_PAGE' });
  };

  const handleClose = () => {
    void setLauncherVisibility(false);
  };

  const pillBase =
    'flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium cursor-pointer select-none whitespace-nowrap';

  const menuItemClass =
    'flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left text-xs font-medium text-white/85 transition-colors hover:bg-white/10 hover:text-white cursor-pointer';

  return (
    <header className="relative z-20 flex w-full shrink-0 flex-col bg-gradient-to-b from-black/30 via-black/10 to-transparent px-6 pb-2 pt-3 select-none">
      <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4">
        <div className="flex shrink-0 items-center gap-2.5">
          {/* Switcher Space Attivo: è l'identità della schermata, non un'etichetta decorativa */}
          <button
            type="button"
            onClick={() => dispatch({ type: 'SET_SPACE_MODAL_OPEN', open: true })}
            className={`${pillBase} lm-pill`}
            title="Gestisci o cambia Spazio di Lavoro (Spaces)"
          >
            <Layers size={13} className="opacity-60" />
            <span className="font-semibold text-white/90">{activeSpace?.name ?? 'Space'}</span>
            <ChevronDown size={11} className="opacity-45" />
          </button>

          {/* ARIA Live notice indicator */}
          {lastNotice && (
            <div
              role="status"
              aria-live="polite"
              className="animate-in fade-in rounded-full bg-white/10 px-3 py-1 text-xs text-white/75"
            >
              {lastNotice}
            </div>
          )}

          {persistError && (
            <div role="alert" className="rounded-full bg-red-500/20 px-3 py-1 text-xs text-red-200">
              {persistError}
            </div>
          )}
        </div>

        {/* Search Bar Universale 5-in-1 */}
        <div className="min-w-[280px] max-w-md flex-1">
          <UniversalSearchBar />
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => dispatch({ type: 'SET_IDEA_VAULT_MODAL_OPEN', open: true })}
            aria-label="Idea Vault (Reel & TikTok)"
            className={`${pillBase} lm-pill`}
            title="Idea Vault & Social Scout (Reel & TikTok)"
          >
            <Sparkles size={13} className="opacity-70" />
            <span>Idee</span>
          </button>

          {/* L'unico accento cromatico della barra: è uno stato, non un'icona */}
          <button
            type="button"
            onClick={handleToggleEdit}
            aria-label="Modalità Modifica Griglia"
            aria-pressed={editMode}
            className={`${pillBase} lm-pill ${editMode ? 'text-amber-200' : ''}`}
          >
            {editMode ? <Check size={14} /> : <Edit3 size={14} className="opacity-70" />}
            <span>{editMode ? 'Fine' : 'Modifica'}</span>
          </button>

          {/* Menu Strumenti secondari per evitare affollamento e rainbow-pill */}
          <div className="relative" ref={toolsMenuRef}>
            <button
              type="button"
              onClick={() => setToolsOpen((prev) => !prev)}
              aria-label="Strumenti Launcher"
              aria-expanded={toolsOpen}
              aria-haspopup="menu"
              className={`${pillBase} lm-pill ${toolsOpen ? 'bg-white/15 text-white' : ''}`}
              title="Strumenti e personalizzazione"
            >
              <MoreHorizontal size={14} className="opacity-75" />
              <span>Strumenti</span>
            </button>

            {toolsOpen && (
              <div
                role="menu"
                className="lm-material--raised absolute right-0 top-full mt-2 min-w-[216px] rounded-2xl border border-white/15 p-1.5 shadow-2xl z-50"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setToolsOpen(false);
                    handleToggleCategories();
                  }}
                  className={menuItemClass}
                >
                  <span className="flex items-center gap-2.5">
                    <LayoutGrid size={14} className="opacity-70" />
                    <span>Vista Categorie</span>
                  </span>
                  {theme.showCategoriesPageOnLaunch && <Check size={13} className="text-white/80" />}
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setToolsOpen(false);
                    dispatch({ type: 'SET_BATCH_CREATOR_OPEN', open: true });
                  }}
                  className={menuItemClass}
                >
                  <span className="flex items-center gap-2.5">
                    <FolderPlus size={14} className="opacity-70" />
                    <span>Nuova Cartella</span>
                  </span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setToolsOpen(false);
                    dispatch({ type: 'OPEN_WORKFLOW_BUILDER' });
                  }}
                  className={menuItemClass}
                >
                  <span className="flex items-center gap-2.5">
                    <Zap size={14} className="opacity-70" />
                    <span>Nuovo Workflow</span>
                  </span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setToolsOpen(false);
                    dispatch({ type: 'SET_THEME_MODAL_OPEN', open: true });
                  }}
                  className={menuItemClass}
                >
                  <span className="flex items-center gap-2.5">
                    <Palette size={14} className="opacity-70" />
                    <span>Tema e Sfondo</span>
                  </span>
                </button>

                <div className="my-1 h-px bg-white/10" />

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setToolsOpen(false);
                    call('system.openLiveTreemap', { open_browser: true }).catch((err) =>
                      console.error('[LauncherTopBar] openLiveTreemap fallito:', err),
                    );
                  }}
                  className={menuItemClass}
                >
                  <span className="flex items-center gap-2.5">
                    <GitBranch size={14} className="opacity-70" />
                    <span>Treemap Live</span>
                  </span>
                </button>
              </div>
            )}
          </div>

          {!theme.hideCloseXButton && (
            <button
              type="button"
              onClick={handleClose}
              aria-label="Chiudi Launcher"
              className="lm-pill ml-1 cursor-pointer rounded-full p-1.5"
            >
              <X size={16} />
            </button>
          )}
        </div>
      </div>
    </header>
  );
};

export default LauncherTopBar;
