import { create } from 'zustand';
import { listen, type UnlistenFn } from '@tauri-apps/api/event';
import { invoke } from '@tauri-apps/api/core';
import { isTauriRuntime } from '@/services/tauriBridge';

export type PreferencesMap = Record<string, unknown>;

export const ANIMATED_COVERS_PREF_KEY = 'jlauncheros_animated_covers_v1';

const LEGACY_LOCALSTORAGE_KEYS = [
  'jlauncheros_notch_quick_apps_v1',
  'jlauncheros_notch_tabs_v1',
  'jlauncheros_notch_bento_widgets_v1',
  'jlauncheros_notch_calendar_size_v1',
  'jlauncheros_spotify_glow_speed',
  'jlauncheros_desktop_dock_mode',
  'jlauncheros_hide_macos_dock',
  'jlauncheros_voxel_style_v1',
  'jlauncheros_voxel_harmony_v1',
  'jlauncheros_reviewed_reel_urls_v1',
  ANIMATED_COVERS_PREF_KEY,
] as const;

interface PreferencesStoreState {
  prefs: PreferencesMap;
  loaded: boolean;
  hydrate: () => Promise<void>;
  patch: (partial: PreferencesMap) => Promise<void>;
}

function readLegacyFromLocalStorage(): PreferencesMap {
  const migrated: PreferencesMap = {};
  for (const key of LEGACY_LOCALSTORAGE_KEYS) {
    try {
      const raw = localStorage.getItem(key);
      if (raw === null) continue;
      try {
        migrated[key] = JSON.parse(raw);
      } catch {
        migrated[key] = raw;
      }
    } catch {
      // ignore storage errors
    }
  }
  return migrated;
}

export const usePreferencesStore = create<PreferencesStoreState>((set, get) => ({
  prefs: readLegacyFromLocalStorage(),
  loaded: false,

  hydrate: async () => {
    if (!isTauriRuntime()) {
      set({ loaded: true });
      return;
    }
    try {
      const remote = await invoke<PreferencesMap>('get_preferences');
      const legacy = readLegacyFromLocalStorage();
      const missingFromDisk: PreferencesMap = {};
      for (const [k, v] of Object.entries(legacy)) {
        if (remote[k] === undefined) {
          missingFromDisk[k] = v;
        }
      }
      if (Object.keys(missingFromDisk).length > 0) {
        const merged = await invoke<PreferencesMap>('patch_preferences', { patch: missingFromDisk });
        set({ prefs: merged, loaded: true });
      } else {
        set({ prefs: remote, loaded: true });
      }
    } catch (err) {
      console.error('[usePreferencesStore] hydrate fallito:', err);
      set({ loaded: true });
    }
  },

  patch: async (partial) => {
    const nextLocal = { ...get().prefs };
    for (const [k, v] of Object.entries(partial)) {
      if (v === null || v === undefined) {
        delete nextLocal[k];
      } else {
        nextLocal[k] = v;
      }
      try {
        if (v === null || v === undefined) {
          localStorage.removeItem(k);
        } else {
          localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
        }
      } catch {
        // ignore storage errors
      }
    }
    set({ prefs: nextLocal });

    if (isTauriRuntime()) {
      try {
        const synced = await invoke<PreferencesMap>('patch_preferences', { patch: partial });
        set({ prefs: synced });
      } catch (err) {
        console.error('[usePreferencesStore] patch_preferences fallito:', err);
      }
    }
  },
}));

let unlistenPrefs: UnlistenFn | null = null;
let prefsStarted = false;

export function ensurePreferencesSynced(): void {
  if (prefsStarted) return;
  prefsStarted = true;
  void usePreferencesStore.getState().hydrate();
  if (isTauriRuntime()) {
    void listen<PreferencesMap>('preferences://updated', (event) => {
      if (event.payload) {
        usePreferencesStore.setState({ prefs: event.payload, loaded: true });
      }
    }).then((fn) => {
      unlistenPrefs = fn;
    });
  }
}

export function stopPreferencesSync(): void {
  unlistenPrefs?.();
  unlistenPrefs = null;
  prefsStarted = false;
}
