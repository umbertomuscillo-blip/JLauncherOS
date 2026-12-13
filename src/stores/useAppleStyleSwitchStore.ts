import { create } from 'zustand';
import { usePreferencesStore } from '@/stores/usePreferencesStore';

export type NotchStyleMode = 'live_activity' | 'bento_ios27';
export type WindowStyleMode = 'visionos26' | 'macos27';
export type DockWidgetMode = 'integrated' | 'floating_capsules';
export type OverlayStyleMode = 'app_clips' | 'macos27_sheet';
export type ColorAppearanceMode = 'system' | 'dark' | 'light';

export const APPLE_STYLE_SWITCH_PREF_KEY = 'jlauncheros_apple_style_switches_v1';

export interface AppleStyleSwitchConfig {
  notchMode: NotchStyleMode;
  windowMode: WindowStyleMode;
  dockWidgetMode: DockWidgetMode;
  overlayMode: OverlayStyleMode;
  colorMode: ColorAppearanceMode;
}

export const DEFAULT_APPLE_STYLE_SWITCHES: AppleStyleSwitchConfig = {
  notchMode: 'live_activity',
  windowMode: 'visionos26',
  dockWidgetMode: 'integrated',
  overlayMode: 'app_clips',
  colorMode: 'dark',
};

interface AppleStyleSwitchState extends AppleStyleSwitchConfig {
  setSwitch: <K extends keyof AppleStyleSwitchConfig>(key: K, value: AppleStyleSwitchConfig[K]) => void;
  toggleNotchMode: () => void;
  toggleWindowMode: () => void;
  toggleDockWidgetMode: () => void;
  toggleOverlayMode: () => void;
  resetDefaults: () => void;
}

function readInitialSwitches(): AppleStyleSwitchConfig {
  const fromPrefs = usePreferencesStore.getState().prefs[APPLE_STYLE_SWITCH_PREF_KEY];
  if (fromPrefs && typeof fromPrefs === 'object') {
    return { ...DEFAULT_APPLE_STYLE_SWITCHES, ...(fromPrefs as Partial<AppleStyleSwitchConfig>) };
  }
  return DEFAULT_APPLE_STYLE_SWITCHES;
}

function persistSwitches(next: AppleStyleSwitchConfig): void {
  void usePreferencesStore.getState().patch({
    [APPLE_STYLE_SWITCH_PREF_KEY]: next,
  });
}

export const useAppleStyleSwitchStore = create<AppleStyleSwitchState>((set, get) => ({
  ...readInitialSwitches(),

  setSwitch: (key, value) => {
    const next: AppleStyleSwitchConfig = {
      notchMode: get().notchMode,
      windowMode: get().windowMode,
      dockWidgetMode: get().dockWidgetMode,
      overlayMode: get().overlayMode,
      colorMode: get().colorMode,
      [key]: value,
    };
    set({ [key]: value } as Partial<AppleStyleSwitchState>);
    persistSwitches(next);
  },

  toggleNotchMode: () => {
    const next = get().notchMode === 'live_activity' ? 'bento_ios27' : 'live_activity';
    get().setSwitch('notchMode', next);
  },

  toggleWindowMode: () => {
    const next = get().windowMode === 'visionos26' ? 'macos27' : 'visionos26';
    get().setSwitch('windowMode', next);
  },

  toggleDockWidgetMode: () => {
    const next = get().dockWidgetMode === 'integrated' ? 'floating_capsules' : 'integrated';
    get().setSwitch('dockWidgetMode', next);
  },

  toggleOverlayMode: () => {
    const next = get().overlayMode === 'app_clips' ? 'macos27_sheet' : 'app_clips';
    get().setSwitch('overlayMode', next);
  },

  resetDefaults: () => {
    set(DEFAULT_APPLE_STYLE_SWITCHES);
    persistSwitches(DEFAULT_APPLE_STYLE_SWITCHES);
  },
}));

// Mantiene sincronizzato lo store quando le preferenze arrivano da un'altra finestra Tauri
usePreferencesStore.subscribe((state) => {
  const raw = state.prefs[APPLE_STYLE_SWITCH_PREF_KEY];
  if (raw && typeof raw === 'object') {
    const merged = { ...DEFAULT_APPLE_STYLE_SWITCHES, ...(raw as Partial<AppleStyleSwitchConfig>) };
    const cur = useAppleStyleSwitchStore.getState();
    if (
      cur.notchMode !== merged.notchMode ||
      cur.windowMode !== merged.windowMode ||
      cur.dockWidgetMode !== merged.dockWidgetMode ||
      cur.overlayMode !== merged.overlayMode ||
      cur.colorMode !== merged.colorMode
    ) {
      useAppleStyleSwitchStore.setState(merged);
    }
  }
});
