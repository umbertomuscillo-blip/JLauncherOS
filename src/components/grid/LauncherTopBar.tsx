import React from 'react';
import {
  Check,
  ChevronDown,
  Edit3,
  FolderPlus,
  GitBranch,
  Layers,
  LayoutGrid,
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
    'flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium cursor-pointer select-none';

  return (
    <header className="relative z-20 flex w-full flex-col bg-gradient-to-b from-black/30 via-black/10 to-transparent px-8 pb-2 pt-3 select-none">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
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
        <div className="mx-6 max-w-lg flex-1">
          <UniversalSearchBar />
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              call('system.openLiveTreemap', { open_browser: true }).catch((err) =>
                console.error('[LauncherTopBar] openLiveTreemap fallito:', err),
              );
            }}
            aria-label="Apri Treemap Live"
            className={`${pillBase} lm-pill`}
            title="Treemap Architetturale Live nel Browser (Ramo 1.3.E)"
          >
            <GitBranch size={13} className="opacity-70 text-emerald-300" />
            <span>Treemap</span>
          </button>

          <button
            type="button"
            onClick={() => dispatch({ type: 'SET_IDEA_VAULT_MODAL_OPEN', open: true })}
            aria-label="Idea Vault (Reel & TikTok)"
            className={`${pillBase} lm-pill text-pink-300 border border-pink-500/20`}
            title="Idea Vault & Social Scout (Reel & TikTok)"
          >
            <Sparkles size={13} className="opacity-80 text-pink-400" />
            <span>Idee</span>
          </button>

          <button
            type="button"
            onClick={() => dispatch({ type: 'OPEN_WORKFLOW_BUILDER' })}
            aria-label="Crea Workflow 1-Click"
            className={`${pillBase} lm-pill`}
            title="Crea Workflow 1-Click"
          >
            <Zap size={13} className="opacity-60" />
            <span>Workflow</span>
          </button>

          <button
            type="button"
            onClick={() => dispatch({ type: 'SET_THEME_MODAL_OPEN', open: true })}
            aria-label="Personalizza Tema e Sfondo"
            className={`${pillBase} lm-pill`}
          >
            <Palette size={14} className="opacity-60" />
            <span>Tema</span>
          </button>

          <button
            type="button"
            onClick={() => dispatch({ type: 'SET_BATCH_CREATOR_OPEN', open: true })}
            aria-label="Crea cartella in batch"
            className={`${pillBase} lm-pill`}
          >
            <FolderPlus size={14} className="opacity-60" />
            <span>Cartella</span>
          </button>

          <button
            type="button"
            onClick={handleToggleCategories}
            aria-label="Attiva/Disattiva vista Categorie"
            aria-pressed={theme.showCategoriesPageOnLaunch}
            className={`${pillBase} lm-pill`}
          >
            <LayoutGrid size={14} className="opacity-70" />
            <span>Categorie</span>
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
