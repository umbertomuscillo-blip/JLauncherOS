import { create } from 'zustand';

export type Transition3DStyleId =
  | 'cube'
  | 'book'
  | 'flip'
  | 'accordion'
  | 'cylinder'
  | 'deck'
  | 'windmill'
  | 'parallax';

export type BinauralRoomId = 'studio' | 'living' | 'cinema' | 'club' | 'arena' | 'car';
export type HeadphoneEqPresetId = 'Studio 4K' | 'Bass Boost' | 'Vocal' | 'Harman' | 'Late Night';
export type EdgeLedMode = 'ambilight' | 'rainbow' | 'dual_pulse' | 'breathing' | 'bass_strobe';

export interface EdgeLedConfig {
  enabled: boolean;
  mode: EdgeLedMode;
  colorPrimary: string;
  colorSecondary: string;
  intensity: number; // 0..100
  reactivity: number; // 0..100
}

export const DEFAULT_EDGE_LED: EdgeLedConfig = {
  enabled: true,
  mode: 'ambilight',
  colorPrimary: '#38bdf8',
  colorSecondary: '#a855f7',
  intensity: 65,
  reactivity: 80,
};

export interface NightLabV2FeatureFlags {
  transitions3d: boolean;
  opticalLiquidGlass: boolean;
  voxelVerseV2: boolean;
  radialPocketShelf: boolean;
  notchEqWeatherTimer: boolean;
  widgetsV2: boolean;
}

export interface NightLabV2State {
  /** Se true, la Versione 2.0 (Night Lab ASUS) è attiva nel Launcher e nel Notch */
  enabled: boolean;
  /** Stato di approvazione: pending | approved | rejected */
  approvalStatus: 'pending' | 'approved' | 'rejected';
  /** Se true, il cassetto di controllo e approvazione V2 è aperto */
  inspectorOpen: boolean;
  /** Stile attivo tra le 8 transizioni 3D cambio pagina (Samsung TouchWiz x2) */
  transition3DStyle: Transition3DStyleId;
  /** Stanza acustica binaurale (Martin Rieger 6-Rooms) */
  binauralRoom: BinauralRoomId;
  /** Preset Equalizzatore 10-bande per Cuffie/AirPods */
  headphoneEqPreset: HeadphoneEqPresetId;
  /** Singole feature attivabili/disattivabili singolarmente */
  features: NightLabV2FeatureFlags;
  /** Configurazione striscia LED / Glow perimetrale a ritmo di musica (#9) */
  edgeLed: EdgeLedConfig;
  toggleV2: () => void;
  setEnabled: (v: boolean) => void;
  setInspectorOpen: (v: boolean) => void;
  setTransition3DStyle: (s: Transition3DStyleId) => void;
  setBinauralRoom: (r: BinauralRoomId) => void;
  setHeadphoneEqPreset: (p: HeadphoneEqPresetId) => void;
  setEdgeLed: (patch: Partial<EdgeLedConfig>) => void;
  toggleFeature: (key: keyof NightLabV2FeatureFlags) => void;
  approveV2: () => void;
  rejectV2: () => void;
}

const STORAGE_KEY = 'jlauncheros.nightlab.v2.state';

function loadPersisted(): Partial<NightLabV2State> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    // ignore storage errors
  }
  return {};
}

function savePersisted(state: Partial<NightLabV2State>) {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        enabled: state.enabled,
        approvalStatus: state.approvalStatus,
        transition3DStyle: state.transition3DStyle,
        binauralRoom: state.binauralRoom,
        headphoneEqPreset: state.headphoneEqPreset,
        features: state.features,
        edgeLed: state.edgeLed,
      }),
    );
  } catch {
    // ignore storage errors
  }
}

const initial = loadPersisted();

export const useNightLabV2Store = create<NightLabV2State>((set, get) => ({
  enabled: initial.enabled ?? false,
  approvalStatus: initial.approvalStatus ?? 'pending',
  inspectorOpen: false,
  transition3DStyle: initial.transition3DStyle ?? 'cube',
  binauralRoom: initial.binauralRoom ?? 'studio',
  headphoneEqPreset: initial.headphoneEqPreset ?? 'Studio 4K',
  features: initial.features ?? {
    transitions3d: true,
    opticalLiquidGlass: true,
    voxelVerseV2: true,
    radialPocketShelf: true,
    notchEqWeatherTimer: true,
    widgetsV2: true,
  },
  edgeLed: { ...DEFAULT_EDGE_LED, ...(initial.edgeLed ?? {}) },
  toggleV2: () => {
    const next = !get().enabled;
    set({ enabled: next });
    savePersisted(get());
    window.dispatchEvent(new CustomEvent('jlauncheros:v2-changed', { detail: { enabled: next } }));
  },
  setEnabled: (v) => {
    set({ enabled: v });
    savePersisted(get());
    window.dispatchEvent(new CustomEvent('jlauncheros:v2-changed', { detail: { enabled: v } }));
  },
  setInspectorOpen: (v) => set({ inspectorOpen: v }),
  setTransition3DStyle: (s) => {
    set({ transition3DStyle: s });
    savePersisted(get());
  },
  setBinauralRoom: (r) => {
    set({ binauralRoom: r });
    savePersisted(get());
  },
  setHeadphoneEqPreset: (p) => {
    set({ headphoneEqPreset: p });
    savePersisted(get());
  },
  setEdgeLed: (patch) => {
    const next = { ...get().edgeLed, ...patch };
    set({ edgeLed: next });
    savePersisted(get());
  },
  toggleFeature: (key) => {
    const current = get().features;
    const nextFeatures = { ...current, [key]: !current[key] };
    set({ features: nextFeatures });
    savePersisted(get());
  },
  approveV2: () => {
    set({ enabled: true, approvalStatus: 'approved', inspectorOpen: false });
    savePersisted(get());
  },
  rejectV2: () => {
    set({ enabled: false, approvalStatus: 'rejected', inspectorOpen: false });
    savePersisted(get());
  },
}));

// Sync cross-window (Launcher <-> Notch <-> Dock) via storage event
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key === STORAGE_KEY && e.newValue) {
      try {
        const parsed = JSON.parse(e.newValue);
        useNightLabV2Store.setState({
          enabled: Boolean(parsed.enabled),
          approvalStatus: parsed.approvalStatus ?? 'pending',
          transition3DStyle: parsed.transition3DStyle ?? 'cube',
          binauralRoom: parsed.binauralRoom ?? 'studio',
          headphoneEqPreset: parsed.headphoneEqPreset ?? 'Studio 4K',
          features: parsed.features ?? useNightLabV2Store.getState().features,
          edgeLed: { ...DEFAULT_EDGE_LED, ...(parsed.edgeLed ?? {}) },
        });
      } catch {
        // ignore parse errors
      }
    }
  });
}
