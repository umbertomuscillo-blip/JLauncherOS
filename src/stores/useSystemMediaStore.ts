import { create } from 'zustand';
import { listen, type UnlistenFn } from '@tauri-apps/api/event';
import { invoke } from '@tauri-apps/api/core';
import { isTauriRuntime } from '@/services/tauriBridge';
import type { MediaTrackInfo } from '~types';

interface SystemMediaStoreState {
  mediaInfo: MediaTrackInfo | null;
  syncedAtClientMs: number;
  initialized: boolean;
  setMediaInfo: (info: MediaTrackInfo | null) => void;
  refreshNow: (forceFresh?: boolean) => Promise<void>;
}

export const useSystemMediaStore = create<SystemMediaStoreState>((set) => ({
  mediaInfo: null,
  syncedAtClientMs: typeof performance !== 'undefined' ? performance.now() : Date.now(),
  initialized: false,
  setMediaInfo: (info) =>
    set({
      mediaInfo: info,
      syncedAtClientMs: typeof performance !== 'undefined' ? performance.now() : Date.now(),
      initialized: true,
    }),
  refreshNow: async (forceFresh = false) => {
    if (!isTauriRuntime()) return;
    try {
      const fresh = await invoke<MediaTrackInfo | null>('get_cached_media_status', {
        forceFresh,
      });
      set({
        mediaInfo: fresh,
        syncedAtClientMs: typeof performance !== 'undefined' ? performance.now() : Date.now(),
        initialized: true,
      });
    } catch (err) {
      console.warn('[useSystemMediaStore] refreshNow fallito:', err);
    }
  },
}));

let listenerCount = 0;
let unlistenFn: UnlistenFn | null = null;
let initPromise: Promise<void> | null = null;

/**
 * Sottoscrive lo store all'evento push `media://state-updated` emesso dal poller unico Rust.
 * Usa un reference counter per evitare listener duplicati tra più componenti nella stessa WebView.
 */
export function retainMediaSubscription(): () => void {
  listenerCount += 1;
  if (listenerCount === 1 && isTauriRuntime()) {
    initPromise = (async () => {
      try {
        const cached = await invoke<MediaTrackInfo | null>('get_cached_media_status');
        useSystemMediaStore.getState().setMediaInfo(cached);
      } catch (err) {
        console.warn('[useSystemMediaStore] get_cached_media_status fallito:', err);
      }
      if (listenerCount > 0 && !unlistenFn) {
        unlistenFn = await listen<MediaTrackInfo | null>('media://state-updated', (event) => {
          useSystemMediaStore.getState().setMediaInfo(event.payload ?? null);
        });
      }
    })();
  }

  return () => {
    listenerCount = Math.max(0, listenerCount - 1);
    if (listenerCount === 0) {
      const fn = unlistenFn;
      unlistenFn = null;
      if (fn) {
        fn();
      } else if (initPromise) {
        void initPromise.then(() => {
          if (listenerCount === 0 && unlistenFn) {
            unlistenFn();
            unlistenFn = null;
          }
        });
      }
    }
  };
}
