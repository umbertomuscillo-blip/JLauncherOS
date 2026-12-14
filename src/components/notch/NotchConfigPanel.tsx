import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Calendar, Check, ChevronLeft, ChevronRight, Plus, RefreshCw, Search, Sun, Volume2, X } from 'lucide-react';
import { AppIcon } from '@/components/grid/AppIcon';
import { getSystemVolume, setSystemVolume, syncUniHubToAppleCalendar } from '@/services/tauriBridge';
import { useIPCBridge } from '@/context/IPCBridgeContext';
import type { AppItem, ScannedAppItem } from '~types';

type AnyAppItem = AppItem | ScannedAppItem;
export type CalendarWidgetSize = '1x1' | '2x1';
export type NotchConfigurableTab = 'bento' | 'media' | 'shelf' | 'timer' | 'colors' | 'teleprompter';
export type BentoConfigurableWidget = 'timer' | 'music' | 'ross' | 'apps' | 'calendar' | 'weather';

const ALL_TABS: { id: NotchConfigurableTab; label: string }[] = [
  { id: 'bento', label: 'Bento' },
  { id: 'media', label: 'Musica' },
  { id: 'shelf', label: 'Shelf' },
  { id: 'timer', label: 'Timer' },
  { id: 'colors', label: 'Colors' },
  { id: 'teleprompter', label: 'Prompt' },
];

const ALL_BENTO_WIDGETS: { id: BentoConfigurableWidget; label: string }[] = [
  { id: 'timer', label: 'Timer' },
  { id: 'music', label: 'Musica' },
  { id: 'ross', label: 'Ross' },
  { id: 'apps', label: 'App (6)' },
  { id: 'calendar', label: 'Calendario' },
  { id: 'weather', label: 'Meteo' },
];

interface ModularStripProps<T extends string> {
  title: string;
  items: readonly { id: T; label: string }[];
  activeIds: T[];
  onChange: (next: T[]) => void;
}

function ModularStrip<T extends string>({ title, items, activeIds, onChange }: ModularStripProps<T>) {
  const labelMap = new Map(items.map((i) => [i.id, i.label]));
  const inactive = items.filter((i) => !activeIds.includes(i.id));

  const move = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= activeIds.length) return;
    const next = [...activeIds];
    const current = next[idx];
    const swap = next[target];
    if (current !== undefined && swap !== undefined) {
      next[idx] = swap;
      next[target] = current;
      onChange(next);
    }
  };

  return (
    <div className="flex flex-col gap-1 px-2 py-1 rounded-xl bg-white/[0.05] border border-white/10">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <span className="text-[9.5px] font-bold uppercase tracking-wider text-white/60">{title}</span>
        <div className="flex items-center gap-1 flex-wrap">
          {activeIds.map((id, idx) => (
            <div
              key={id}
              className="flex items-center gap-0.5 pl-1.5 pr-1 py-0.5 rounded-full bg-white/12 border border-white/15 text-[9.5px] font-semibold text-white"
            >
              <button
                type="button"
                disabled={idx === 0}
                onClick={(e) => {
                  e.stopPropagation();
                  move(idx, -1);
                }}
                className="text-white/50 hover:text-white disabled:opacity-25 cursor-pointer"
                title="Sposta a sinistra"
              >
                <ChevronLeft size={9} />
              </button>
              <span className="px-0.5">{labelMap.get(id) ?? id}</span>
              <button
                type="button"
                disabled={idx === activeIds.length - 1}
                onClick={(e) => {
                  e.stopPropagation();
                  move(idx, 1);
                }}
                className="text-white/50 hover:text-white disabled:opacity-25 cursor-pointer"
                title="Sposta a destra"
              >
                <ChevronRight size={9} />
              </button>
              {activeIds.length > 1 && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onChange(activeIds.filter((x) => x !== id));
                  }}
                  className="ml-0.5 text-white/50 hover:text-rose-300 cursor-pointer"
                  title="Rimuovi modulo"
                >
                  <X size={9} />
                </button>
              )}
            </div>
          ))}
          {inactive.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onChange([...activeIds, item.id]);
              }}
              className="flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-white/[0.04] hover:bg-sky-500/25 border border-dashed border-white/20 text-[9.5px] font-medium text-white/60 hover:text-white cursor-pointer"
              title={`Aggiungi ${item.label}`}
            >
              <Plus size={9} />
              <span>{item.label}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

interface NotchConfigPanelProps {
  allApps: AnyAppItem[];
  selectedAppIds: string[];
  onChangeSelectedApps: (ids: string[]) => void;
  enabledTabs: NotchConfigurableTab[];
  onChangeEnabledTabs: (tabs: NotchConfigurableTab[]) => void;
  bentoWidgets: BentoConfigurableWidget[];
  onChangeBentoWidgets: (widgets: BentoConfigurableWidget[]) => void;
  calendarSize: CalendarWidgetSize;
  onChangeCalendarSize: (size: CalendarWidgetSize) => void;
  iconAppearance?: 'light' | 'dark' | 'tinted' | 'clear_colored' | 'chrome';
  glassTintColorHex?: string;
  onClose: () => void;
}

export const NotchConfigPanel: React.FC<NotchConfigPanelProps> = ({
  allApps,
  selectedAppIds,
  onChangeSelectedApps,
  enabledTabs,
  onChangeEnabledTabs,
  bentoWidgets,
  onChangeBentoWidgets,
  calendarSize,
  onChangeCalendarSize,
  iconAppearance = 'light',
  glassTintColorHex = '#0a84ff',
  onClose,
}) => {
  const { call, isAuthenticated } = useIPCBridge();
  const [query, setQuery] = useState('');
  const [syncMsg, setSyncMsg] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [quickVolume, setQuickVolume] = useState<number>(65);
  const [quickBrightness, setQuickBrightness] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem('jlauncheros_display_brightness') ?? 85);
      return Number.isFinite(saved) ? saved : 85;
    } catch {
      return 85;
    }
  });
  const volumeTimerRef = useRef<number | null>(null);
  const latestVolumeRef = useRef<number>(65);

  useEffect(() => {
    let active = true;
    void getSystemVolume().then((v) => {
      if (active) {
        latestVolumeRef.current = v;
        setQuickVolume(v);
      }
    });
    const onVolumeSync = (ev: Event) => {
      const next = (ev as CustomEvent<number>).detail;
      if (typeof next === 'number' && Number.isFinite(next)) {
        latestVolumeRef.current = next;
        setQuickVolume(next);
      }
    };
    window.addEventListener('jlauncheros:system-volume-changed', onVolumeSync);
    return () => {
      active = false;
      window.removeEventListener('jlauncheros:system-volume-changed', onVolumeSync);
      if (volumeTimerRef.current !== null) {
        window.clearTimeout(volumeTimerRef.current);
        volumeTimerRef.current = null;
      }
    };
  }, []);

  const flushVolume = (explicitVol?: number) => {
    if (volumeTimerRef.current !== null) {
      window.clearTimeout(volumeTimerRef.current);
      volumeTimerRef.current = null;
    }
    const target = Math.max(0, Math.min(100, Math.round(explicitVol ?? latestVolumeRef.current)));
    window.dispatchEvent(new CustomEvent('jlauncheros:system-volume-changed', { detail: target }));
    void setSystemVolume(target);
  };

  const handleVolumeSlide = (nextVol: number) => {
    const clamped = Math.max(0, Math.min(100, Math.round(nextVol)));
    latestVolumeRef.current = clamped;
    setQuickVolume(clamped);
    if (volumeTimerRef.current !== null) return;
    volumeTimerRef.current = window.setTimeout(() => {
      volumeTimerRef.current = null;
      flushVolume();
    }, 70);
  };

  const handleBrightnessSlide = (nextBr: number) => {
    setQuickBrightness(nextBr);
    try {
      localStorage.setItem('jlauncheros_display_brightness', String(nextBr));
    } catch {
      // ignore storage error
    }
    if (isAuthenticated) {
      void call('system.setBrightness', { brightness: nextBr }).catch(() => {});
    }
  };

  const handleSyncCalendar = async () => {
    setSyncing(true);
    setSyncMsg(null);
    try {
      const added = await syncUniHubToAppleCalendar();
      setSyncMsg(added > 0 ? `+${added} eventi aggiunti` : 'Già aggiornato');
    } catch {
      setSyncMsg('Errore sync');
    } finally {
      setSyncing(false);
    }
  };

  const selectedApps = useMemo(() => {
    const map = new Map(allApps.map((a) => [a.id, a]));
    return selectedAppIds
      .map((id) => map.get(id))
      .filter((a): a is AnyAppItem => Boolean(a));
  }, [allApps, selectedAppIds]);

  const filteredApps = useMemo(() => {
    const q = query.trim().toLowerCase();
    const visible = allApps.filter((a) => !a.isHidden);
    if (!q) return visible.slice(0, 36);
    return visible.filter((a) => a.name.toLowerCase().includes(q)).slice(0, 36);
  }, [allApps, query]);

  const toggleApp = (appId: string) => {
    if (selectedAppIds.includes(appId)) {
      onChangeSelectedApps(selectedAppIds.filter((id) => id !== appId));
      return;
    }
    if (selectedAppIds.length >= 6) {
      onChangeSelectedApps([...selectedAppIds.slice(1), appId]);
    } else {
      onChangeSelectedApps([...selectedAppIds, appId]);
    }
  };

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className="flex flex-col w-full h-full gap-2 pt-0.5 text-white select-none"
    >
      {/* Header configurazione + 6 slot attivi */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-[11px] font-bold text-white truncate">
            App Rapide Bento ({selectedApps.length}/6)
          </span>
          <div className="flex items-center gap-1">
            {Array.from({ length: 6 }).map((_, idx) => {
              const app = selectedApps[idx];
              if (!app) {
                return (
                  <div
                    key={`empty-${idx}`}
                    className="w-6 h-6 rounded-lg border border-dashed border-white/20 bg-white/[0.03] flex items-center justify-center text-white/30"
                  >
                    <Plus size={10} />
                  </div>
                );
              }
              return (
                <button
                  key={app.id}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onChangeSelectedApps(selectedAppIds.filter((id) => id !== app.id));
                  }}
                  title={`Rimuovi ${app.name}`}
                  className="relative group w-6 h-6 rounded-lg bg-white/10 border border-white/15 flex items-center justify-center cursor-pointer hover:border-rose-400/60"
                >
                  <AppIcon
                    id={app.id}
                    name={app.name}
                    iconCachePath={app.iconCachePath}
                    customIconPath={'customIconPath' in app ? app.customIconPath : undefined}
                    removeIconBg={'removeIconBg' in app ? app.removeIconBg : undefined}
                    sizePx={18}
                    iconAppearance={iconAppearance}
                    glassTintColorHex={glassTintColorHex}
                  />
                  <span className="absolute -top-1 -right-1 w-3 h-3 rounded-full bg-rose-500 text-white hidden group-hover:flex items-center justify-center">
                    <X size={8} />
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onClose();
          }}
          className="flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white text-black text-[10px] font-bold hover:bg-white/90 cursor-pointer shrink-0"
        >
          <Check size={10} />
          <span>Fatto</span>
        </button>
      </div>

      {/* Moduli intercambiabili Barra Notch & Griglia Bento */}
      <ModularStrip
        title="Tab Notch"
        items={ALL_TABS}
        activeIds={enabledTabs}
        onChange={onChangeEnabledTabs}
      />
      <ModularStrip
        title="Widget Bento"
        items={ALL_BENTO_WIDGETS}
        activeIds={bentoWidgets}
        onChange={onChangeBentoWidgets}
      />

      {/* Quick-Slider Volume & Luminosità (ComfyNotch pattern con throttling rAF) */}
      <div className="grid grid-cols-2 gap-2 px-2 py-1 rounded-xl bg-white/[0.05] border border-white/10">
        <label className="flex items-center gap-2 text-[10px] font-semibold text-white/80">
          <Volume2 size={11} className="text-sky-300 shrink-0" />
          <span className="w-10 shrink-0">Volume</span>
          <input
            type="range"
            min={0}
            max={100}
            value={quickVolume}
            onClick={(e) => e.stopPropagation()}
            onChange={(e) => handleVolumeSlide(Number(e.target.value))}
            onPointerUp={() => flushVolume()}
            onKeyUp={() => flushVolume()}
            className="flex-1 h-1 accent-sky-400 cursor-pointer"
          />
          <span className="w-7 text-right font-mono tabular-nums text-[9.5px] text-white/65">{quickVolume}%</span>
        </label>
        <label className="flex items-center gap-2 text-[10px] font-semibold text-white/80">
          <Sun size={11} className="text-amber-300 shrink-0" />
          <span className="w-10 shrink-0">Lum.</span>
          <input
            type="range"
            min={10}
            max={100}
            value={quickBrightness}
            onClick={(e) => e.stopPropagation()}
            onChange={(e) => handleBrightnessSlide(Number(e.target.value))}
            className="flex-1 h-1 accent-amber-400 cursor-pointer"
          />
          <span className="w-7 text-right font-mono tabular-nums text-[9.5px] text-white/65">{quickBrightness}%</span>
        </label>
      </div>

      {/* Controlli Widget Calendario & Sync Apple Calendar */}
      <div className="flex items-center justify-between gap-2 px-2 py-1 rounded-xl bg-white/[0.05] border border-white/10">
        <div className="flex items-center gap-1.5">
          <Calendar size={11} className="text-[#FF3B30]" />
          <span className="text-[10px] font-semibold text-white/80">Calendario Bento:</span>
          {(['1x1', '2x1'] as const).map((sz) => (
            <button
              key={sz}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onChangeCalendarSize(sz);
              }}
              className={`px-2 py-0.5 rounded-full text-[9.5px] font-bold transition-all cursor-pointer ${
                calendarSize === sz
                  ? 'bg-[#FF3B30]/80 text-white'
                  : 'bg-white/10 text-white/60 hover:text-white'
              }`}
            >
              {sz}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          {syncMsg && <span className="text-[9.5px] text-emerald-300 font-medium">{syncMsg}</span>}
          <button
            type="button"
            disabled={syncing}
            onClick={(e) => {
              e.stopPropagation();
              void handleSyncCalendar();
            }}
            className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-[9.5px] font-semibold text-white cursor-pointer disabled:opacity-50"
            title="Scrivi impegni e scadenze UniHub ITPS nel Calendario Apple"
          >
            <RefreshCw size={9} className={syncing ? 'animate-spin' : ''} />
            <span>Sync UniBa → Calendario Apple</span>
          </button>
        </div>
      </div>

      {/* Ricerca app installate */}
      <div className="relative flex items-center">
        <Search size={11} className="absolute left-2.5 text-white/45 pointer-events-none" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => e.stopPropagation()}
          placeholder="Cerca tra le app installate su Mac..."
          className="w-full pl-7 pr-3 py-1 rounded-xl bg-white/[0.08] border border-white/15 text-[11px] text-white placeholder:text-white/40 focus:outline-none focus:border-sky-400/60"
        />
      </div>

      {/* Lista compatta app selezionabili */}
      <div className="grid grid-cols-4 gap-1.5 overflow-y-auto pr-1 flex-1 min-h-0">
        {filteredApps.map((app) => {
          const isSelected = selectedAppIds.includes(app.id);
          return (
            <button
              key={app.id}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                toggleApp(app.id);
              }}
              className={`flex items-center gap-1.5 px-2 py-1 rounded-xl border text-left transition-all cursor-pointer min-w-0 ${
                isSelected
                  ? 'bg-sky-500/20 border-sky-400/50 text-white'
                  : 'bg-white/[0.04] border-white/10 text-white/75 hover:bg-white/[0.1] hover:text-white'
              }`}
              title={app.name}
            >
              <div className="shrink-0">
                <AppIcon
                  id={app.id}
                  name={app.name}
                  iconCachePath={app.iconCachePath}
                  customIconPath={'customIconPath' in app ? app.customIconPath : undefined}
                  removeIconBg={'removeIconBg' in app ? app.removeIconBg : undefined}
                  sizePx={18}
                  iconAppearance={iconAppearance}
                  glassTintColorHex={glassTintColorHex}
                />
              </div>
              <span className="text-[10px] font-medium truncate flex-1">{app.name}</span>
              {isSelected && <Check size={10} className="text-sky-300 shrink-0" />}
            </button>
          );
        })}
      </div>
    </div>
  );
};
