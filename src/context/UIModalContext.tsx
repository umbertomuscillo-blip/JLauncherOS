import { createContext, useContext, type FC, type ReactNode } from 'react';
import type { ThemeAndWallpaperConfig } from '~types';

/**
 * Slice efimero della UI (modali aperte, ricerca, modalità modifica, paginazione).
 * Separato dallo stato persistente per ridurre re-render nei consumer ad alta frequenza.
 */
export interface UIModalStateSlice {
  searchQuery: string;
  editMode: boolean;
  viewIndex: number;
  openFolderId: string | null;
  openWorkflowId?: string | null;
  isBatchCreatorOpen: boolean;
  isThemeModalOpen: boolean;
  customizingAppId: string | null;
  isSpaceModalOpen: boolean;
  isIdeaVaultModalOpen: boolean;
  isHelpMemoriaModalOpen: boolean;
  isJarvisControlModalOpen?: boolean;
  isUniHubModalOpen?: boolean;
  isWorkflowModalOpen: boolean;
  isPrompterrrModalOpen: boolean;
  editingWorkflowId: string | null;
  uninstallingAppId: string | null;
}

const UIModalContext = createContext<UIModalStateSlice | null>(null);
const PersistedThemeContext = createContext<ThemeAndWallpaperConfig | null>(null);

export const UIModalProvider: FC<{
  uiState: UIModalStateSlice;
  theme: ThemeAndWallpaperConfig;
  children: ReactNode;
}> = ({ uiState, theme, children }) => (
  <PersistedThemeContext.Provider value={theme}>
    <UIModalContext.Provider value={uiState}>{children}</UIModalContext.Provider>
  </PersistedThemeContext.Provider>
);

export function useUIModalState(): UIModalStateSlice {
  const ctx = useContext(UIModalContext);
  if (ctx === null) {
    throw new Error('useUIModalState deve essere usato dentro <LauncherStateProvider>');
  }
  return ctx;
}

export function usePersistedTheme(): ThemeAndWallpaperConfig {
  const ctx = useContext(PersistedThemeContext);
  if (ctx === null) {
    throw new Error('usePersistedTheme deve essere usato dentro <LauncherStateProvider>');
  }
  return ctx;
}
