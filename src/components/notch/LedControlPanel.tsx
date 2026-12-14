import React, { useCallback, useEffect, useState } from 'react';
import { Activity, Bluetooth, Check, Lightbulb, Power, RefreshCw } from 'lucide-react';
import { useIPCBridge } from '@/context/IPCBridgeContext';

interface LedStatusPayload {
  power?: boolean;
  connected?: boolean;
  device_name?: string;
  r?: number;
  g?: number;
  b?: number;
  rgb?: [number, number, number];
  brightness?: number;
  audio_sync_active?: boolean;
  audio_sync?: {
    active?: boolean;
    running?: boolean;
    mode?: string;
    base_color?: [number, number, number];
    sensitivity?: number;
    last_vu?: number;
    last_bass_hit?: boolean;
  };
}

interface LedControlPanelProps {
  ledPower: boolean;
  onChangeLedPower: (power: boolean) => void;
  ledAudioSync: boolean;
  onChangeLedAudioSync: (active: boolean) => void;
  autoVinylSync: boolean;
  onChangeAutoVinylSync: (active: boolean) => void;
  effectiveVinylHex: string;
  onClose: () => void;
}

const COLOR_PRESETS = [
  { name: 'Stanza', hex: '#E78738', r: 231, g: 135, b: 56 },
  { name: 'Strobo Bianco', hex: '#FFFFFF', r: 255, g: 255, b: 255 },
  { name: 'Bianco Caldo', hex: '#FFD6A5', r: 255, g: 214, b: 165 },
  { name: 'Rosso Puro', hex: '#FF0000', r: 255, g: 0, b: 0 },
  { name: 'House Club', hex: '#FF2878', r: 255, g: 40, b: 120 },
  { name: 'Blu Notte', hex: '#0A84FF', r: 10, g: 132, b: 255 },
  { name: 'Viola Neon', hex: '#BF5AF2', r: 191, g: 90, b: 242 },
  { name: 'Cyberpunk', hex: '#00F0FF', r: 0, g: 240, b: 255 },
  { name: 'Tramonto', hex: '#FF5500', r: 255, g: 85, b: 0 },
  { name: 'Verde Smeraldo', hex: '#30D158', r: 48, g: 209, b: 88 },
] as const;

const SYNC_MODES = [
  { id: 'bass_strobe', label: 'Strobo Bassi' },
  { id: 'bass_pulse', label: 'Bass Pulse' },
  { id: 'neon_jump', label: 'Neon Jump' },
  { id: 'rgb_spectrum', label: 'Spettro RGB' },
  { id: 'white_flash', label: 'Flash' },
] as const;

function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

export function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '');
  const num = parseInt(clean.length === 6 ? clean : '0a84ff', 16);
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

function getLuminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  return 0.299 * r + 0.587 * g + 0.114 * b;
}

export function pickBestVinylColor(palette: { primary: string; secondary: string; accent?: string }): string {
  const candidates = [palette.primary, palette.secondary, palette.accent].filter(
    (c): c is string => Boolean(c),
  );
  const bright = candidates.find((c) => getLuminance(c) >= 45);
  if (bright) return bright;
  return candidates.sort((a, b) => getLuminance(b) - getLuminance(a))[0] ?? '#FF5500';
}

export const LedControlPanel: React.FC<LedControlPanelProps> = ({
  ledPower,
  onChangeLedPower,
  ledAudioSync,
  onChangeLedAudioSync,
  autoVinylSync,
  onChangeAutoVinylSync,
  effectiveVinylHex,
  onClose,
}) => {
  const { call, isAuthenticated } = useIPCBridge();
  const [connected, setConnected] = useState<boolean>(false);
  const [deviceName, setDeviceName] = useState<string>('Bojia BLE');
  const [rgb, setRgb] = useState<{ r: number; g: number; b: number }>(() => hexToRgb(effectiveVinylHex));
  const [brightness, setBrightness] = useState<number>(80);
  const [syncMode, setSyncMode] = useState<string>('bass_pulse');
  const [sensitivity, setSensitivity] = useState<number>(1.1);
  const [vuLevel, setVuLevel] = useState<number>(0);
  const [bassHit, setBassHit] = useState<boolean>(false);
  const [testing, setTesting] = useState<boolean>(false);
  const [testNote, setTestNote] = useState<string | null>(null);

  const refreshStatus = useCallback(async () => {
    if (!isAuthenticated) {
      setConnected(false);
      setTestNote('Daemon :8765 non connesso');
      return;
    }
    setTesting(true);
    try {
      const res = await call<LedStatusPayload>('iot.led.getStatus');
      const st = res.result ?? {};
      const isConn = Boolean(st.connected);
      setConnected(isConn);
      if (st.device_name) setDeviceName(st.device_name);
      if (typeof st.power === 'boolean') onChangeLedPower(st.power);
      const baseCol = st.audio_sync?.base_color;
      if ((st.audio_sync?.running || st.audio_sync_active) && Array.isArray(baseCol) && baseCol.length === 3) {
        setRgb({ r: baseCol[0], g: baseCol[1], b: baseCol[2] });
      } else if (Array.isArray(st.rgb) && st.rgb.length === 3) {
        setRgb({ r: st.rgb[0], g: st.rgb[1], b: st.rgb[2] });
      } else if (typeof st.r === 'number' && typeof st.g === 'number' && typeof st.b === 'number') {
        setRgb({ r: st.r, g: st.g, b: st.b });
      }
      if (typeof st.brightness === 'number') setBrightness(st.brightness);
      const syncActive =
        typeof st.audio_sync?.running === 'boolean'
          ? st.audio_sync.running
          : typeof st.audio_sync?.active === 'boolean'
            ? st.audio_sync.active
            : st.audio_sync_active;
      if (typeof syncActive === 'boolean') {
        onChangeLedAudioSync(syncActive);
      }
      if (st.audio_sync?.mode) setSyncMode(st.audio_sync.mode);
      if (typeof st.audio_sync?.sensitivity === 'number') setSensitivity(st.audio_sync.sensitivity);
      setTestNote(isConn ? 'Dispositivo BLE pronto' : 'Striscia LED non rilevata');
    } catch {
      setConnected(false);
      setTestNote('Errore test BLE');
    } finally {
      setTesting(false);
    }
  }, [isAuthenticated, call, onChangeLedPower, onChangeLedAudioSync]);

  useEffect(() => {
    void refreshStatus();
  }, [refreshStatus]);

  useEffect(() => {
    if (!ledAudioSync || !isAuthenticated) {
      setVuLevel(0);
      setBassHit(false);
      return;
    }
    const timer = window.setInterval(() => {
      void call<LedStatusPayload>('iot.led.getStatus')
        .then((res) => {
          const sync = res.result?.audio_sync;
          if (sync) {
            if (typeof sync.last_vu === 'number') setVuLevel(sync.last_vu);
            if (typeof sync.last_bass_hit === 'boolean') setBassHit(sync.last_bass_hit);
          }
        })
        .catch(() => {});
    }, 100);
    return () => window.clearInterval(timer);
  }, [ledAudioSync, isAuthenticated, call]);

  const applyColor = (r: number, g: number, b: number, nextBrightness = brightness) => {
    setRgb({ r, g, b });
    if (!isAuthenticated) return;
    void call('iot.led.setColor', { r, g, b, brightness: nextBrightness }).catch((err) =>
      console.error('[LedControlPanel] iot.led.setColor fallito:', err),
    );
    if (ledAudioSync) {
      void call('iot.led.startAudioSync', {
        mode: syncMode,
        base_color: [r, g, b],
        sensitivity,
      }).catch((err) => console.error('[LedControlPanel] update base_color fallito:', err));
    }
  };

  const togglePower = () => {
    const next = !ledPower;
    onChangeLedPower(next);
    if (!isAuthenticated) return;
    void call('iot.led.setPower', { power: next }).catch((err) =>
      console.error('[LedControlPanel] iot.led.setPower fallito:', err),
    );
  };

  const toggleSync = (modeOverride?: string, sensitivityOverride?: number) => {
    const targetMode = modeOverride ?? syncMode;
    const targetSens = sensitivityOverride ?? sensitivity;
    if (modeOverride) setSyncMode(modeOverride);
    const next = modeOverride || sensitivityOverride !== undefined ? true : !ledAudioSync;
    onChangeLedAudioSync(next);
    if (!isAuthenticated) return;
    const rpc = next ? 'iot.led.startAudioSync' : 'iot.led.stopAudioSync';
    const params = next
      ? { mode: targetMode, base_color: [rgb.r, rgb.g, rgb.b], sensitivity: targetSens }
      : {};
    void call(rpc, params).catch((err) => console.error(`[LedControlPanel] ${rpc} fallito:`, err));
  };

  useEffect(() => {
    if (!autoVinylSync) return;
    const next = hexToRgb(effectiveVinylHex);
    setRgb(next);
    setTestNote(`Auto Vinile: ${effectiveVinylHex}`);
  }, [autoVinylSync, effectiveVinylHex]);

  const applyManualColor = (r: number, g: number, b: number) => {
    if (autoVinylSync) {
      onChangeAutoVinylSync(false);
    }
    applyColor(r, g, b);
  };

  const applyVinylColor = () => {
    const next = hexToRgb(effectiveVinylHex);
    applyColor(next.r, next.g, next.b);
    setTestNote(`Colore Vinile: ${effectiveVinylHex}`);
  };

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className="flex flex-col justify-between w-full h-full gap-2 pt-0.5 text-white select-none"
    >
      {/* Riga 1: Stato connessione BLE + Power + Testa + Fatto */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div
            className={`flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-semibold border ${
              connected
                ? 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40'
                : 'bg-white/[0.06] text-white/65 border-white/15'
            }`}
          >
            <Bluetooth size={10} />
            <span>{connected ? `${deviceName} · Connesso` : `${deviceName} · Non rilevato`}</span>
          </div>
          {testNote && <span className="text-[10px] text-white/55 truncate">{testNote}</span>}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            disabled={testing}
            onClick={(e) => {
              e.stopPropagation();
              void refreshStatus();
            }}
            className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/10 hover:bg-white/20 text-[10px] font-medium text-white cursor-pointer disabled:opacity-50"
          >
            <RefreshCw size={10} className={testing ? 'animate-spin' : ''} />
            <span>Testa BLE</span>
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              togglePower();
            }}
            className={`flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold cursor-pointer transition-all ${
              ledPower
                ? 'bg-amber-400 text-black'
                : 'bg-white/10 text-white/75 hover:bg-white/20'
            }`}
          >
            <Power size={10} />
            <span>{ledPower ? 'Accesi' : 'Spenti'}</span>
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onClose();
            }}
            className="flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white text-black text-[10px] font-bold hover:bg-white/90 cursor-pointer"
          >
            <Check size={10} />
            <span>Fatto</span>
          </button>
        </div>
      </div>

      {/* Riga 2: Preset Colori Rapidi + Picker RGB + Slider Luminosità */}
      <div className="flex items-center justify-between gap-3 px-2.5 py-1.5 rounded-xl bg-white/[0.05] border border-white/10">
        <div className="flex items-center gap-1.5">
          <Lightbulb size={11} className="text-amber-300 shrink-0" />
          <span className="text-[10px] font-semibold text-white/75 mr-1">Colore:</span>
          {COLOR_PRESETS.map((p) => {
            const active = rgb.r === p.r && rgb.g === p.g && rgb.b === p.b;
            return (
              <button
                key={p.name}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  applyManualColor(p.r, p.g, p.b);
                }}
                title={p.name}
                className={`w-5 h-5 rounded-full border transition-transform cursor-pointer hover:scale-110 ${
                  active ? 'border-white scale-110 ring-2 ring-white/40' : 'border-white/25'
                }`}
                style={{ backgroundColor: p.hex }}
              />
            );
          })}
          <input
            type="color"
            value={rgbToHex(rgb.r, rgb.g, rgb.b)}
            onClick={(e) => e.stopPropagation()}
            onChange={(e) => {
              const next = hexToRgb(e.target.value);
              applyManualColor(next.r, next.g, next.b);
            }}
            title="Scegli colore personalizzato"
            className="w-6 h-5 rounded cursor-pointer bg-transparent border-0 p-0 ml-1"
          />
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              applyVinylColor();
            }}
            title={`Sincronizza colore LED con il vinile (${effectiveVinylHex})`}
            className="flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-white/10 hover:bg-white/20 text-[9.5px] font-semibold text-amber-200 border border-amber-300/30 cursor-pointer ml-1 shrink-0"
          >
            <span
              className="w-2.5 h-2.5 rounded-full border border-white/40 shrink-0"
              style={{ backgroundColor: effectiveVinylHex }}
            />
            <span>Vinile</span>
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              const nextAuto = !autoVinylSync;
              onChangeAutoVinylSync(nextAuto);
              if (nextAuto) {
                applyVinylColor();
              }
            }}
            title="Aggiorna automaticamente il colore LED al cambio canzone"
            className={`px-1.5 py-0.5 rounded-full text-[9px] font-bold border cursor-pointer shrink-0 transition-all ${
              autoVinylSync
                ? 'bg-amber-400 text-black border-amber-300'
                : 'bg-white/5 text-white/60 border-white/15 hover:text-white'
            }`}
          >
            Auto
          </button>
        </div>

        <div className="flex items-center gap-2 min-w-[160px]">
          <span className="text-[10px] text-white/65 shrink-0">Luce {brightness}%</span>
          <input
            type="range"
            min={5}
            max={100}
            value={brightness}
            onClick={(e) => e.stopPropagation()}
            onChange={(e) => {
              const val = Number(e.target.value);
              setBrightness(val);
              applyColor(rgb.r, rgb.g, rgb.b, val);
            }}
            className="w-full accent-amber-400 cursor-pointer h-1.5"
          />
        </div>
      </div>

      {/* Riga 3: Audio Sync (30-140 Hz) + Soglia Kick */}
      <div className="flex flex-col gap-1.5 px-2.5 py-1.5 rounded-xl bg-white/[0.05] border border-white/10">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                toggleSync();
              }}
              className={`flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold border transition-all cursor-pointer ${
                ledAudioSync
                  ? 'bg-sky-500/30 text-sky-200 border-sky-400/50'
                  : 'bg-white/10 text-white/70 border-white/15 hover:text-white'
              }`}
            >
              <Activity size={10} />
              <span>Audio Sync {ledAudioSync ? 'ON' : 'OFF'}</span>
            </button>
            <div className="flex items-center gap-1.5 min-w-[130px]">
              <span className="text-[9.5px] text-white/65 shrink-0">Soglia {sensitivity.toFixed(2)}</span>
              <input
                type="range"
                min={0.4}
                max={2.0}
                step={0.05}
                value={sensitivity}
                onClick={(e) => e.stopPropagation()}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setSensitivity(val);
                  if (ledAudioSync) {
                    toggleSync(syncMode, val);
                  }
                }}
                title="Soglia trigger bassi/kick (più alto = solo kick forti)"
                className="w-20 accent-sky-400 cursor-pointer h-1.5"
              />
            </div>
          </div>

          <div className="flex items-center gap-1 flex-wrap justify-end">
            {SYNC_MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  toggleSync(m.id);
                }}
                className={`px-2 py-0.5 rounded-full text-[9.5px] font-medium transition-all cursor-pointer ${
                  ledAudioSync && syncMode === m.id
                    ? 'bg-sky-400 text-black font-bold'
                    : 'bg-white/[0.06] text-white/65 hover:bg-white/15 hover:text-white'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>
        {ledAudioSync && (
          <div className="flex items-center gap-2 pt-0.5">
            <span
              className={`w-2 h-2 rounded-full shrink-0 transition-colors ${
                bassHit ? 'bg-white shadow-[0_0_8px_#fff]' : 'bg-white/20'
              }`}
              title={bassHit ? 'Kick rilevato!' : 'In attesa di kick'}
            />
            <div className="relative flex-1 h-2 rounded-full bg-white/10 overflow-hidden">
              <div
                className={`h-full transition-all duration-75 ${
                  bassHit ? 'bg-white' : 'bg-sky-400/80'
                }`}
                style={{ width: `${Math.min(100, Math.round(vuLevel * 100))}%` }}
              />
              <div
                className="absolute top-0 bottom-0 w-0.5 bg-amber-300 shadow-[0_0_4px_#fcd34d]"
                style={{ left: `${Math.min(98, Math.max(5, Math.round((1 / (sensitivity * 1.5)) * 100)))}%` }}
                title="Linea soglia trigger"
              />
            </div>
            <span className="text-[9px] text-white/55 tabular-nums w-8 text-right">
              {Math.round(vuLevel * 100)}%
            </span>
          </div>
        )}
      </div>
    </div>
  );
};
