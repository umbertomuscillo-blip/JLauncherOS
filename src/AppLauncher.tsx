import { useCallback, useEffect, useState, type FC } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useVisibilityPause } from '@/context/VisibilityPauseContext';
import { useLauncherDispatch, useLauncherState } from '@/context/LauncherStateContext';
import { consumePendingOpenVinyl, setLauncherVisibility, onOpenVinylStudio } from '@/services/tauriBridge';
import { useAppScan } from '@/hooks/useAppScan';
import { useAmbientTint } from '@/hooks/useAmbientTint';
import { useTrackpadSwipe } from '@/hooks/useTrackpadSwipe';
import { LauncherTopBar } from '@/components/grid/LauncherTopBar';
import { LauncherSidebar } from '@/components/grid/LauncherSidebar';
import { FreeLayoutGrid } from '@/components/grid/FreeLayoutGrid';
import { CategoriesView } from '@/components/grid/CategoriesView';
import { PageSwitcher } from '@/components/grid/PageSwitcher';
import { LaunchMeDock } from '@/components/shelf/LaunchMeDock';
import FolderModal from '@/components/folders/FolderModal';
import WorkflowFolderModal from '@/components/spaces/WorkflowFolderModal';
import BatchFolderCreator from '@/components/folders/BatchFolderCreator';
import WallpaperRenderer from '@/components/wallpaper/WallpaperRenderer';
import ThemeSettingsModal from '@/components/settings/ThemeSettingsModal';
import AppIconCustomizerModal from '@/components/grid/AppIconCustomizerModal';
import SpaceSwitcherModal from '@/components/spaces/SpaceSwitcherModal';
import WorkflowBuilderModal from '@/components/spaces/WorkflowBuilderModal';
import CleanUninstallModal from '@/components/settings/CleanUninstallModal';
import IdeaVaultModal from '@/components/ideas/IdeaVaultModal';
import DiskDashboard from '@/components/help_memoria/DiskDashboard';
import JarvisControlModal from '@/components/help_memoria/JarvisControlModal';
import UniHubModal from '@/components/help_memoria/UniHubModal';
import VinylTurntableStudio from '@/components/music/VinylTurntableStudio';
import PromptPipelineView from '@/components/prompterrr/PromptPipelineView';
import NightLabV2Controller from '@/components/settings/NightLabV2Controller';
import { useNightLabV2Store } from '@/stores/useNightLabV2Store';
import { useAppleStyleSwitchStore } from '@/stores/useAppleStyleSwitchStore';
import { AppleStyleSwitchOrnament } from '@/components/settings/AppleStyleSwitchOrnament';
import { ParkedFeaturesModal } from '@/components/settings/ParkedFeaturesModal';
import { pageCountOf } from '@/lib/gridLayout';

const AppLauncher: FC = () => {
  const { isLauncherVisible } = useVisibilityPause();
  const {
    viewIndex,
    editMode,
    theme,
    placements,
    openFolderId,
    openWorkflowId,
    isBatchCreatorOpen,
    isThemeModalOpen,
    customizingAppId,
    isSpaceModalOpen,
    isIdeaVaultModalOpen,
    isHelpMemoriaModalOpen,
    isJarvisControlModalOpen,
    isUniHubModalOpen,
    isPrompterrrModalOpen,
    isWorkflowModalOpen,
    uninstallingAppId,
    spaces,
    activeSpaceId,
    notchMetrics,
  } = useLauncherState();
  const dispatch = useLauncherDispatch();

  // Direzione dello slide per animazione Framer Motion: 1 = avanti (verso sinistra), -1 = indietro (verso destra)
  const [pageDirection, setPageDirection] = useState<1 | -1>(1);
  const [isVinylStudioOpen, setIsVinylStudioOpen] = useState(false);
  const [isSwitchOrnamentOpen, setIsSwitchOrnamentOpen] = useState(false);
  const [isParkedModalOpen, setIsParkedModalOpen] = useState(false);
  const colorMode = useAppleStyleSwitchStore((s) => s.colorMode);
  const resolvedTheme =
    colorMode === 'system'
      ? typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: light)').matches
        ? 'light'
        : 'dark'
      : colorMode;

  // Hot Corner (Rust) -> apertura Vinyl Turntable Studio (con consumo flag pending anti-race)
  useEffect(() => {
    let unlisten: (() => void) | undefined;
    let cancelled = false;
    onOpenVinylStudio(() => setIsVinylStudioOpen(true))
      .then((fn) => {
        if (cancelled) fn();
        else unlisten = fn;
      })
      .catch((err) => console.error('[AppLauncher] onOpenVinylStudio fallito:', err));

    void consumePendingOpenVinyl()
      .then((pending) => {
        if (!cancelled && pending) {
          setIsVinylStudioOpen(true);
        }
      })
      .catch((err) => console.error('[AppLauncher] consumePendingOpenVinyl fallito:', err));

    return () => {
      cancelled = true;
      unlisten?.();
    };
  }, []);

  // Scansione e prefetch automatici coordinati con la visibilità
  useAppScan(isLauncherVisible);

  // Il materiale segue il wallpaper che sta dietro la finestra
  useAmbientTint(theme.wallpaper.type, theme.wallpaper.filePath, theme.wallpaper.blurIntensity);

  const hasCategories = theme.showCategoriesPageOnLaunch;
  const isCategoriesView = hasCategories && viewIndex === 0;
  const currentGridPage = hasCategories ? Math.max(0, viewIndex - 1) : viewIndex;
  const totalGridPages = Math.max(1, pageCountOf(placements));
  const totalItems = hasCategories ? 1 + totalGridPages : totalGridPages;

  // Gestione Swipe orizzontale a due dita da Trackpad macOS
  const handleSwipeLeft = useCallback(() => {
    if (viewIndex < totalItems - 1) {
      setPageDirection(1);
      dispatch({ type: 'SET_VIEW', viewIndex: viewIndex + 1 });
    } else if (spaces.length > 1) {
      // Al termine delle pagine, passa allo Space successivo
      const currentSpaceIdx = spaces.findIndex((s) => s.id === activeSpaceId);
      const nextSpaceIdx = (currentSpaceIdx + 1) % spaces.length;
      const nextSpace = spaces[nextSpaceIdx];
      if (nextSpace) {
        setPageDirection(1);
        dispatch({ type: 'SWITCH_SPACE', spaceId: nextSpace.id });
      }
    }
  }, [viewIndex, totalItems, spaces, activeSpaceId, dispatch]);

  const handleSwipeRight = useCallback(() => {
    if (viewIndex > 0) {
      setPageDirection(-1);
      dispatch({ type: 'SET_VIEW', viewIndex: viewIndex - 1 });
    } else if (spaces.length > 1) {
      // Alla prima pagina, passa allo Space precedente
      const currentSpaceIdx = spaces.findIndex((s) => s.id === activeSpaceId);
      const prevSpaceIdx = (currentSpaceIdx - 1 + spaces.length) % spaces.length;
      const prevSpace = spaces[prevSpaceIdx];
      if (prevSpace) {
        setPageDirection(-1);
        dispatch({ type: 'SWITCH_SPACE', spaceId: prevSpace.id });
      }
    }
  }, [viewIndex, spaces, activeSpaceId, dispatch]);

  const isModalOpen = Boolean(
    openFolderId !== null ||
    openWorkflowId != null ||
    isBatchCreatorOpen ||
    isThemeModalOpen ||
    customizingAppId !== null ||
    isSpaceModalOpen ||
    isIdeaVaultModalOpen ||
    isHelpMemoriaModalOpen ||
    isJarvisControlModalOpen ||
    Boolean(isUniHubModalOpen) ||
    isPrompterrrModalOpen ||
    isWorkflowModalOpen ||
    uninstallingAppId !== null ||
    isVinylStudioOpen
  );

  // Gestione tasto Esc gerarchica (Modal tema/icone/cartelle -> Edit Mode -> Chiusura Launcher)
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      const target = event.target as HTMLElement | null;
      const isInput =
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);

      // Scorciatoia Option+V per aprire / chiudere il Vinyl Turntable Studio (inattivo durante digitazione)
      if (event.altKey && event.code === 'KeyV' && !isInput) {
        event.preventDefault();
        event.stopPropagation();
        setIsVinylStudioOpen((prev) => !prev);
        return;
      }

      // Scorciatoia Option+P per aprire / chiudere Prompterrr Zero-Friction (inattivo durante digitazione)
      if (event.altKey && event.code === 'KeyP' && !isInput) {
        event.preventDefault();
        event.stopPropagation();
        dispatch({ type: 'SET_PROMPTERRR_MODAL_OPEN', open: !isPrompterrrModalOpen });
        return;
      }

      // Scorciatoie standard macOS (⌘W, ⌘H per chiudere/nascondere, ⌘, per impostazioni)
      if ((event.metaKey || event.ctrlKey) && !event.shiftKey && !event.altKey) {
        if (event.key === ',' || event.code === 'Comma') {
          event.preventDefault();
          event.stopPropagation();
          dispatch({ type: 'SET_THEME_MODAL_OPEN', open: true });
          return;
        }
        if (event.key.toLowerCase() === 'w' || event.key.toLowerCase() === 'h') {
          event.preventDefault();
          event.stopPropagation();
          void setLauncherVisibility(false);
          return;
        }
      }

      // Scorciatoie ⌘1, ⌘2, ⌘3, ⌘5... per switch rapido tra gli Spaces (⌘4 escluso per non collidere con la hotkey di sistema)
      if (
        (event.metaKey || event.ctrlKey) &&
        !event.shiftKey &&
        !event.altKey &&
        ['1', '2', '3', '5', '6', '7', '8', '9'].includes(event.key)
      ) {
        const spaceIndex = Number(event.key) - 1;
        const targetSpace = spaces[spaceIndex];
        if (targetSpace) {
          event.preventDefault();
          event.stopPropagation();
          dispatch({ type: 'SWITCH_SPACE', spaceId: targetSpace.id });
          return;
        }
      }

      if (event.key === 'Escape') {
        if (isVinylStudioOpen) {
          event.preventDefault();
          event.stopPropagation();
          setIsVinylStudioOpen(false);
          return;
        }
        if (uninstallingAppId !== null) {
          event.preventDefault();
          event.stopPropagation();
          dispatch({ type: 'CLOSE_UNINSTALLER' });
          return;
        }

        if (isSpaceModalOpen) {
          event.preventDefault();
          event.stopPropagation();
          dispatch({ type: 'SET_SPACE_MODAL_OPEN', open: false });
          return;
        }

        if (isIdeaVaultModalOpen) {
          event.preventDefault();
          event.stopPropagation();
          dispatch({ type: 'SET_IDEA_VAULT_MODAL_OPEN', open: false });
          return;
        }

        if (isPrompterrrModalOpen) {
          event.preventDefault();
          event.stopPropagation();
          dispatch({ type: 'SET_PROMPTERRR_MODAL_OPEN', open: false });
          return;
        }

        if (isHelpMemoriaModalOpen) {
          event.preventDefault();
          event.stopPropagation();
          dispatch({ type: 'SET_HELP_MEMORIA_MODAL_OPEN', open: false });
          return;
        }

        if (isJarvisControlModalOpen) {
          event.preventDefault();
          event.stopPropagation();
          dispatch({ type: 'SET_JARVIS_CONTROL_MODAL_OPEN', open: false });
          return;
        }

        if (isUniHubModalOpen) {
          event.preventDefault();
          event.stopPropagation();
          dispatch({ type: 'SET_UNIHUB_MODAL_OPEN', open: false });
          return;
        }

        if (isWorkflowModalOpen) {
          event.preventDefault();
          event.stopPropagation();
          dispatch({ type: 'CLOSE_WORKFLOW_BUILDER' });
          return;
        }

        if (isThemeModalOpen) {
          event.preventDefault();
          event.stopPropagation();
          dispatch({ type: 'SET_THEME_MODAL_OPEN', open: false });
          return;
        }

        if (customizingAppId !== null) {
          event.preventDefault();
          event.stopPropagation();
          dispatch({ type: 'CLOSE_APP_CUSTOMIZER' });
          return;
        }

        if (openFolderId !== null) {
          event.preventDefault();
          event.stopPropagation();
          dispatch({ type: 'CLOSE_FOLDER' });
          return;
        }

        if (openWorkflowId != null) {
          event.preventDefault();
          event.stopPropagation();
          dispatch({ type: 'CLOSE_WORKFLOW' });
          return;
        }

        if (isBatchCreatorOpen) {
          event.preventDefault();
          event.stopPropagation();
          dispatch({ type: 'SET_BATCH_CREATOR_OPEN', open: false });
          return;
        }

        if (editMode) {
          event.preventDefault();
          event.stopPropagation();
          dispatch({ type: 'SET_EDIT_MODE', enabled: false });
          return;
        }

        // P0-07: Se l'evento proviene da un input/textarea o dropdown interattivo,
        // lasciamo che sia il componente figlio a gestire Esc (cancellazione query, chiusura picker)
        const target = event.target as HTMLElement | null;
        const isInputTarget =
          target !== null &&
          (target.tagName === 'INPUT' ||
            target.tagName === 'TEXTAREA' ||
            target.isContentEditable ||
            Boolean(target.closest('input, textarea, [data-search-bar], [data-dropdown]')));

        if (isInputTarget) {
          return;
        }

        // Se nessun modale o edit mode è attivo, Esc chiude il Launcher
        event.preventDefault();
        void setLauncherVisibility(false);
        return;
      }

      // P0-06: Navigazione tra le pagine della griglia con le frecce da tastiera (← e →)
      // Guard: non intercettare frecce se il target è un campo di testo (INPUT/TEXTAREA)
      if (!isModalOpen && !editMode) {
        const target = event.target as HTMLElement | null;
        const isInputTarget =
          target !== null &&
          (target.tagName === 'INPUT' ||
            target.tagName === 'TEXTAREA' ||
            target.isContentEditable);

        if (!isInputTarget) {
          if (event.key === 'ArrowRight') {
            event.preventDefault();
            handleSwipeLeft();
          } else if (event.key === 'ArrowLeft') {
            event.preventDefault();
            handleSwipeRight();
          }
        }
      }
    };

    // Usiamo capture phase per intercettare prima del listener globale di chiusura finestra
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [
    editMode,
    openFolderId,
    openWorkflowId,
    isBatchCreatorOpen,
    isThemeModalOpen,
    customizingAppId,
    isSpaceModalOpen,
    isIdeaVaultModalOpen,
    isHelpMemoriaModalOpen,
    isJarvisControlModalOpen,
    isUniHubModalOpen,
    isPrompterrrModalOpen,
    isWorkflowModalOpen,
    uninstallingAppId,
    isVinylStudioOpen,
    spaces,
    isModalOpen,
    handleSwipeLeft,
    handleSwipeRight,
    dispatch,
  ]);

  useTrackpadSwipe({
    onSwipeLeft: handleSwipeLeft,
    onSwipeRight: handleSwipeRight,
    disabled: isModalOpen,
    threshold: 45,
    cooldownMs: 400,
  });

  // Stile dinamico Liquid Glass vs Flat
  const isFlat = theme.uiTheme === 'flat';
  const v2Enabled = useNightLabV2Store((s) => s.enabled);
  const v2Optical = useNightLabV2Store((s) => s.features.opticalLiquidGlass);

  return (
    <div
      data-apple-theme={resolvedTheme}
      onClick={(e) => {
        // Cliccando sullo sfondo vuoto (non su bottoni, icone, modali o widget), chiude il Launcher
        if (e.target === e.currentTarget && !isModalOpen && !editMode) {
          void setLauncherVisibility(false);
        }
      }}
      className={`fixed inset-0 flex flex-col text-[var(--ink-primary)] select-none overflow-hidden transition-colors duration-300 ${
        isFlat
          ? 'bg-neutral-950/60 backdrop-blur-[var(--lg-blur)]'
          : resolvedTheme === 'light'
            ? 'bg-white/6'
            : 'bg-black/10'
      } ${v2Enabled && v2Optical ? 'v2-optical-active' : ''}`}
    >
      {/* Motore Globale Versione 2.0 (solo se abilitato esplicitamente) */}
      {v2Enabled && <NightLabV2Controller />}
      {/* Motore Wallpaper (Statico, Dinamico HEIC, Live Video, Sole, Meteo) */}
      <WallpaperRenderer />

      {/* Area di rispetto per il Notch hardware di macOS */}
      <div
        style={{
          height: notchMetrics.hasNotch
            ? `${Math.max(notchMetrics.topInset, 32) + 4}px`
            : '36px',
        }}
        className="shrink-0 transition-all duration-300"
        aria-hidden="true"
      />

      {/* Barra superiore: controlli Edit Mode, Categorie, Chiudi, + Cartella, Tema */}
      <LauncherTopBar />

      {/* Contenuto principale: Sidebar Hybrid Control Center + Griglia Free-Layout con fade verticale */}
      <div className="min-h-0 flex-1 flex w-full items-stretch">
        <LauncherSidebar onOpenVinylStudio={() => setIsVinylStudioOpen(true)} />
        <main
          className={`min-h-0 flex-1 flex flex-col items-center relative w-full px-6 py-1.5 ${
            isCategoriesView
              ? 'justify-start overflow-y-auto overflow-x-hidden [mask-image:linear-gradient(to_bottom,transparent_0%,black_20px,black_calc(100%-20px),transparent_100%)]'
              : 'justify-center overflow-hidden'
          }`}
        >
          {isCategoriesView ? (
            <CategoriesView />
          ) : (
            <FreeLayoutGrid currentGridPage={currentGridPage} pageDirection={pageDirection} />
          )}
        </main>
      </div>

      {/* Barra inferiore: Switcher paginato + LaunchMe Custom Dock */}
      <footer className="relative shrink-0 flex flex-col items-center gap-2 pb-3 pt-1 z-20">
        <PageSwitcher totalPages={totalGridPages} />
        <LaunchMeDock onOpenVinylStudio={() => setIsVinylStudioOpen(true)} />
      </footer>

      <AppleStyleSwitchOrnament
        open={isSwitchOrnamentOpen}
        onClose={() => setIsSwitchOrnamentOpen(false)}
      />
      <ParkedFeaturesModal
        open={isParkedModalOpen}
        onClose={() => setIsParkedModalOpen(false)}
      />

      {/* Modale Spazi di Lavoro (Spaces) */}
      <AnimatePresence>
        {isSpaceModalOpen && <SpaceSwitcherModal />}
      </AnimatePresence>

      {/* Modale Idea Vault (Social Reel & TikTok Ingest) */}
      <AnimatePresence>
        {isIdeaVaultModalOpen && <IdeaVaultModal />}
      </AnimatePresence>

      {/* Modale Mac Health Studio (Storage APFS & Riscaldamento CPU) */}
      <AnimatePresence>
        {isHelpMemoriaModalOpen && <DiskDashboard />}
      </AnimatePresence>

      {/* Modale JARVIS Control Center (CPU/VRAM ASUS, Modem Xiaomi, Wi-Fi/LAN, Chat) */}
      <AnimatePresence>
        {isJarvisControlModalOpen && <JarvisControlModal />}
      </AnimatePresence>

      {/* Modale Ampia Università / UniHub ITPS */}
      <AnimatePresence>
        {isUniHubModalOpen && <UniHubModal />}
      </AnimatePresence>

      {/* Modale Prompterrr AST (Option+P) */}
      <AnimatePresence>
        {isPrompterrrModalOpen && (
          <PromptPipelineView
            onClose={() => dispatch({ type: 'SET_PROMPTERRR_MODAL_OPEN', open: false })}
          />
        )}
      </AnimatePresence>

      {/* Modale Creazione / Modifica Workflow 1-Click */}
      <AnimatePresence>
        {isWorkflowModalOpen && <WorkflowBuilderModal />}
      </AnimatePresence>

      {/* Modale Cartella Ibrida (App + Finder Folders) */}
      <AnimatePresence>
        {openFolderId !== null && <FolderModal />}
      </AnimatePresence>

      {/* Modale Cartella-Workflow (Avvia Tutto o Singola App) */}
      <AnimatePresence>
        {openWorkflowId != null && <WorkflowFolderModal />}
      </AnimatePresence>

      {/* Modale Creazione Cartelle in Batch */}
      <AnimatePresence>
        {isBatchCreatorOpen && <BatchFolderCreator />}
      </AnimatePresence>

      {/* Modale Impostazioni Tema & Wallpaper Engine */}
      <AnimatePresence>
        {isThemeModalOpen && <ThemeSettingsModal />}
      </AnimatePresence>

      {/* Modale Personalizzazione Singola Icona App */}
      <AnimatePresence>
        {customizingAppId !== null && <AppIconCustomizerModal />}
      </AnimatePresence>

      {/* Modale Clean Uninstaller (Step 4B) */}
      <AnimatePresence>
        {uninstallingAppId !== null && <CleanUninstallModal />}
      </AnimatePresence>

      {/* Studio Giradischi Vinile & Visualizer Full-Screen (Fase 8) */}
      <AnimatePresence>
        {isVinylStudioOpen && (
          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.96 }}
            transition={{ duration: 0.22 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-3xl overflow-hidden select-none"
          >
            <VinylTurntableStudio onClose={() => setIsVinylStudioOpen(false)} />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default AppLauncher;
