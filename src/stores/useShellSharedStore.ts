import { create } from 'zustand';
import { emit, listen, type UnlistenFn } from '@tauri-apps/api/event';
import {
  DEFAULT_NOTCH_METRICS,
  DEFAULT_THEME_WALLPAPER,
  type AppItem,
  type FolderItem,
  type NotchMetrics,
  type ThemeAndWallpaperConfig,
} from '~types';
import { loadLayout, saveLayout } from '@/lib/layoutStorage';
import { getNotchMetrics, isTauriRuntime, scanApps } from '@/services/tauriBridge';

export const SHELL_SNAPSHOT_EVENT = 'shell://snapshot-updated' as const;
export const NOTCH_METRICS_CHANGED_EVENT = 'notch://metrics-changed' as const;

export interface ShellSharedState {
  apps: AppItem[];
  folders: FolderItem[];
  theme: ThemeAndWallpaperConfig;
  notchMetrics: NotchMetrics;
  iconRevision: number;
  lastNotice?: string;
  hydrateLight: () => Promise<void>;
  publishFromLauncher: (patch: Partial<Pick<ShellSharedState, 'apps' | 'folders' | 'theme' | 'notchMetrics' | 'iconRevision' | 'lastNotice'>>) => void;
  updateThemeFromDock: (patch: Partial<ThemeAndWallpaperConfig>) => void;
}

function loadInitialFoldersAndTheme(): { folders: FolderItem[]; theme: ThemeAndWallpaperConfig } {
  if (typeof localStorage === 'undefined') {
    return { folders: [], theme: DEFAULT_THEME_WALLPAPER };
  }
  const loaded = loadLayout();
  const persisted = loaded.data;
  if (!persisted) {
    return { folders: [], theme: DEFAULT_THEME_WALLPAPER };
  }
  const activeSpace =
    persisted.spaces?.find((s) => s.id === persisted.activeSpaceId) ?? persisted.spaces?.[0];
  return {
    folders: activeSpace?.folders ?? persisted.folders ?? [],
    theme: { ...DEFAULT_THEME_WALLPAPER, ...persisted.theme },
  };
}

const initial = loadInitialFoldersAndTheme();

export const useShellSharedStore = create<ShellSharedState>((set, get) => ({
  apps: [],
  folders: initial.folders,
  theme: initial.theme,
  notchMetrics: DEFAULT_NOTCH_METRICS,
  iconRevision: 0,
  lastNotice: undefined,

  hydrateLight: async () => {
    const { folders, theme } = loadInitialFoldersAndTheme();
    set({ folders, theme });
    try {
      const metrics = await getNotchMetrics();
      set({ notchMetrics: metrics });
    } catch (err) {
      console.warn('[useShellSharedStore] getNotchMetrics fallito:', err);
    }
    try {
      const res = await scanApps([]);
      const mapped: AppItem[] = res.apps.map((a) => ({
        ...a,
        isHidden: false,
      }));
      set({ apps: mapped });
    } catch (err) {
      console.warn('[useShellSharedStore] scanApps leggero fallito:', err);
    }
  },

  publishFromLauncher: (patch) => {
    set(patch);
  },

  updateThemeFromDock: (patch) => {
    const nextTheme = { ...get().theme, ...patch };
    set({ theme: nextTheme });
    const persisted = loadLayout().data;
    if (persisted) {
      saveLayout({ ...persisted, theme: nextTheme });
    }
    if (isTauriRuntime()) {
      void emit('state://persisted-changed', { source: 'dock', timestamp: Date.now() }).catch(() => {});
    }
  },
}));

let lightSyncStarted = false;
let unlistenPersisted: UnlistenFn | null = null;
let unlistenSnapshot: UnlistenFn | null = null;
let unlistenNotchMetrics: UnlistenFn | null = null;

export function ensureLightShellSync(): void {
  if (lightSyncStarted) return;
  lightSyncStarted = true;
  void useShellSharedStore.getState().hydrateLight();

  if (isTauriRuntime()) {
    void listen('state://persisted-changed', () => {
      const { folders, theme } = loadInitialFoldersAndTheme();
      useShellSharedStore.setState({ folders, theme });
    }).then((fn) => {
      unlistenPersisted = fn;
    });

    void listen<{ lastNotice?: string }>(SHELL_SNAPSHOT_EVENT, (ev) => {
      if (ev.payload && typeof ev.payload.lastNotice === 'string') {
        useShellSharedStore.setState({ lastNotice: ev.payload.lastNotice });
      }
    }).then((fn) => {
      unlistenSnapshot = fn;
    });

    void listen<NotchMetrics>(NOTCH_METRICS_CHANGED_EVENT, (ev) => {
      if (ev.payload) {
        useShellSharedStore.setState({ notchMetrics: ev.payload });
      }
    }).then((fn) => {
      unlistenNotchMetrics = fn;
    });
  }
}

export function stopLightShellSync(): void {
  unlistenPersisted?.();
  unlistenSnapshot?.();
  unlistenNotchMetrics?.();
  unlistenPersisted = null;
  unlistenSnapshot = null;
  unlistenNotchMetrics = null;
  lightSyncStarted = false;
}
