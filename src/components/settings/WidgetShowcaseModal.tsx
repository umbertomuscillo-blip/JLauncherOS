import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { LayoutGrid, Plus, X } from 'lucide-react';
import { useLauncherDispatch } from '@/context/LauncherStateContext';
import type { WidgetConfig, WidgetSize, WidgetType } from '~types';
import { ClockWidget } from '@/components/widgets/SystemWidgets/ClockWidget';
import { CalendarWidget } from '@/components/widgets/SystemWidgets/CalendarWidget';
import { HardwareWidget } from '@/components/widgets/SystemWidgets/HardwareWidget';
import DaemonTelemetryWidget from '@/components/widgets/SystemWidgets/DaemonTelemetryWidget';
import { MusicWidget } from '@/components/widgets/MusicWidget';
import { WeatherWidget } from '@/components/widgets/WeatherWidget';
import { PixelPetWidget } from '@/components/widgets/PixelPetWidget';

interface WidgetShowcaseModalProps {
  isOpen: boolean;
  onClose: () => void;
}

type CategoryFilter = 'all' | 'clock' | 'calendar' | 'music' | 'weather' | 'system';

interface ShowcaseItem {
  code: string;
  category: Exclude<CategoryFilter, 'all'>;
  type: WidgetType;
  title: string;
  styleId: string;
  styleLabel: string;
  defaultSize: WidgetSize;
  extraSettings?: Record<string, unknown>;
}

const SHOWCASE_ITEMS: ShowcaseItem[] = [
  // #1 Orologi
  { code: '#1.1', category: 'clock', type: 'clock', title: 'Orologio', styleId: 'analog', styleLabel: 'Analogico', defaultSize: '2x2' },
  { code: '#1.2', category: 'clock', type: 'clock', title: 'Orologio', styleId: 'digital_flip', styleLabel: 'Digital Flip', defaultSize: '2x1' },
  { code: '#1.3', category: 'clock', type: 'clock', title: 'Orologio', styleId: 'world_clock', styleLabel: 'World Clock', defaultSize: '2x1' },
  { code: '#1.4', category: 'clock', type: 'clock', title: 'Orologio', styleId: 'braun', styleLabel: 'Braun', defaultSize: '2x2' },
  { code: '#1.5', category: 'clock', type: 'clock', title: 'Orologio', styleId: 'mondaine', styleLabel: 'Mondaine', defaultSize: '2x2' },

  // #2 Calendario
  { code: '#2.1', category: 'calendar', type: 'calendar', title: 'Calendario', styleId: 'dot_matrix', styleLabel: 'Dot Matrix', defaultSize: '2x2' },
  { code: '#2.2', category: 'calendar', type: 'calendar', title: 'Calendario', styleId: 'month', styleLabel: 'Mese', defaultSize: '2x2' },
  { code: '#2.3', category: 'calendar', type: 'calendar', title: 'Calendario', styleId: 'agenda', styleLabel: 'Agenda', defaultSize: '2x2' },
  { code: '#2.4', category: 'calendar', type: 'calendar', title: 'Calendario', styleId: 'secretary', styleLabel: 'Segretaria', defaultSize: '2x2' },

  // #3 Musica & Vinile
  { code: '#3.1', category: 'music', type: 'music', title: 'Musica', styleId: 'vinyl', styleLabel: 'Vinile', defaultSize: '2x2', extraSettings: { vinylSkin: 'classic' } },
  { code: '#3.2', category: 'music', type: 'music', title: 'Musica', styleId: 'full_cover', styleLabel: 'Copertina', defaultSize: '2x2' },
  { code: '#3.3', category: 'music', type: 'music', title: 'Musica', styleId: 'minimal', styleLabel: 'Minimale', defaultSize: '2x1' },
  { code: '#3.4', category: 'music', type: 'music', title: 'Musica', styleId: 'cd_slot', styleLabel: 'CD Slot', defaultSize: '2x2' },

  // #4 Meteo Live
  { code: '#4.1', category: 'weather', type: 'weather', title: 'Meteo', styleId: 'minimal', styleLabel: 'Minimale', defaultSize: '1x1' },
  { code: '#4.2', category: 'weather', type: 'weather', title: 'Meteo', styleId: 'compact', styleLabel: 'Compact', defaultSize: '2x1' },
  { code: '#4.3', category: 'weather', type: 'weather', title: 'Meteo', styleId: 'forecast', styleLabel: 'Forecast', defaultSize: '2x2' },
  { code: '#4.4', category: 'weather', type: 'weather', title: 'Meteo', styleId: 'panel', styleLabel: 'Panel', defaultSize: '2x2' },
  { code: '#4.5', category: 'weather', type: 'weather', title: 'Meteo', styleId: 'almanac', styleLabel: 'Almanac', defaultSize: '2x2' },
  { code: '#4.6', category: 'weather', type: 'weather', title: 'Meteo', styleId: 'horizon', styleLabel: 'Horizon', defaultSize: '2x1' },
  { code: '#4.7', category: 'weather', type: 'weather', title: 'Meteo', styleId: 'bold', styleLabel: 'Bold', defaultSize: '2x2' },
  { code: '#4.8', category: 'weather', type: 'weather', title: 'Meteo', styleId: 'story', styleLabel: 'Story', defaultSize: '2x2' },
  { code: '#4.9', category: 'weather', type: 'weather', title: 'Meteo', styleId: 'pastel', styleLabel: 'Pastel', defaultSize: '2x1' },

  // #5 Hardware M4, #6 Pixel Pet, #7 Daemon Telemetry
  { code: '#5.1', category: 'system', type: 'hardware', title: 'Apple Silicon M4', styleId: 'gauges', styleLabel: 'Gauges', defaultSize: '2x1' },
  { code: '#5.2', category: 'system', type: 'hardware', title: 'Apple Silicon M4', styleId: 'graphs', styleLabel: 'Graphs', defaultSize: '2x2' },
  { code: '#5.3', category: 'system', type: 'hardware', title: 'Apple Silicon M4', styleId: 'minimal', styleLabel: 'Minimale', defaultSize: '2x1' },
  { code: '#6.1', category: 'system', type: 'pixelpet', title: 'Pixel Pet', styleId: 'default', styleLabel: 'Pixel Pet', defaultSize: '1x1' },
  { code: '#7.1', category: 'system', type: 'daemon_telemetry', title: 'Daemon Telemetry', styleId: 'default', styleLabel: 'Telemetria M4', defaultSize: '2x1' },
];

const CATEGORIES: { id: CategoryFilter; label: string }[] = [
  { id: 'all', label: 'Tutti (26)' },
  { id: 'clock', label: 'Orologi (5)' },
  { id: 'calendar', label: 'Calendario (4)' },
  { id: 'music', label: 'Musica (3)' },
  { id: 'weather', label: 'Meteo (9)' },
  { id: 'system', label: 'Sistema & Pet (5)' },
];

const SIZE_DIMENSIONS: Record<WidgetSize, { width: number; height: number }> = {
  '1x1': { width: 150, height: 150 },
  '1x2': { width: 150, height: 310 },
  '2x1': { width: 310, height: 150 },
  '2x2': { width: 310, height: 310 },
  '3x2': { width: 460, height: 310 },
  '4x2': { width: 520, height: 260 },
  '4x4': { width: 520, height: 520 },
};

function renderPreviewWidget(item: ShowcaseItem, size: WidgetSize) {
  const widget: WidgetConfig = {
    id: `showcase-${item.code}`,
    type: item.type,
    size,
    settings: {
      style: item.styleId,
      ...(item.extraSettings ?? {}),
    },
  };

  switch (item.type) {
    case 'clock':
      return <ClockWidget widget={widget} size={size} />;
    case 'calendar':
      return <CalendarWidget widget={widget} size={size} />;
    case 'music':
      return <MusicWidget widget={widget} size={size} />;
    case 'weather':
      return <WeatherWidget widget={widget} size={size} />;
    case 'hardware':
      return <HardwareWidget widget={widget} size={size} />;
    case 'pixelpet':
      return <PixelPetWidget widget={widget} size={size} />;
    case 'daemon_telemetry':
      return <DaemonTelemetryWidget widget={widget} size={size} />;
    default:
      return null;
  }
}

export const WidgetShowcaseModal: React.FC<WidgetShowcaseModalProps> = ({ isOpen, onClose }) => {
  const dispatch = useLauncherDispatch();
  const [category, setCategory] = useState<CategoryFilter>('all');
  const [overrideSize, setOverrideSize] = useState<WidgetSize | 'auto'>('auto');

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const filteredItems = useMemo(
    () => (category === 'all' ? SHOWCASE_ITEMS : SHOWCASE_ITEMS.filter((i) => i.category === category)),
    [category],
  );

  if (!isOpen) return null;

  const handleAdd = (item: ShowcaseItem, size: WidgetSize) => {
    const widget: WidgetConfig = {
      id: `widget-${item.type}-${Date.now()}`,
      type: item.type,
      size,
      settings: {
        ...(item.styleId !== 'default' ? { style: item.styleId } : {}),
        ...(item.extraSettings ?? {}),
      },
    };
    dispatch({ type: 'ADD_WIDGET', widget });
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Galleria Completa Widget"
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-2xl flex flex-col text-white select-none"
    >
      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-b border-white/10 shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-2xl bg-sky-500/20 border border-sky-400/30 flex items-center justify-center">
            <LayoutGrid size={18} className="text-sky-300" />
          </div>
          <div>
            <h2 className="text-base font-bold tracking-tight">Galleria & Revisione Widget</h2>
            <p className="text-xs text-white/55">
              Tutti i widget e gli stili numerati dal vivo: confronta, scegli o segnami cosa rifare
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {/* Size override */}
          <div className="flex items-center gap-1 bg-white/5 border border-white/10 rounded-full p-1 text-[11px]">
            {(['auto', '1x1', '2x1', '2x2'] as const).map((sz) => (
              <button
                key={sz}
                type="button"
                onClick={() => setOverrideSize(sz)}
                className={`px-2.5 py-1 rounded-full font-semibold transition-all cursor-pointer ${
                  overrideSize === sz ? 'bg-white text-black' : 'text-white/60 hover:text-white'
                }`}
              >
                {sz === 'auto' ? 'Consigliata' : sz.replace('x', '×')}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Chiudi galleria"
            className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white/80 hover:text-white transition-colors cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>
      </header>

      {/* Category Filter Bar */}
      <div className="flex items-center gap-2 px-6 py-3 border-b border-white/10 overflow-x-auto shrink-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {CATEGORIES.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => setCategory(cat.id)}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer shrink-0 ${
              category === cat.id
                ? 'bg-sky-400/25 text-sky-200 border border-sky-400/50'
                : 'bg-white/5 text-white/60 hover:text-white border border-white/10'
            }`}
          >
            {cat.label}
          </button>
        ))}
      </div>

      {/* Live Showcase Grid */}
      <div className="flex-1 overflow-y-auto p-6">
        <div className="flex flex-wrap gap-6 items-start justify-center">
          {filteredItems.map((item) => {
            const activeSize = overrideSize === 'auto' ? item.defaultSize : overrideSize;
            const dims = SIZE_DIMENSIONS[activeSize];

            return (
              <div
                key={item.code}
                className="flex flex-col gap-3 p-4 rounded-3xl bg-white/[0.04] border border-white/10 hover:border-white/25 transition-colors"
              >
                {/* Card Header */}
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="px-2 py-0.5 rounded-full bg-amber-400/20 border border-amber-400/40 text-amber-200 text-[11px] font-bold font-mono">
                      {item.code}
                    </span>
                    <span className="text-xs font-semibold text-white truncate">
                      {item.title} · <span className="text-white/65">{item.styleLabel}</span>
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleAdd(item, activeSize)}
                    className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/15 hover:bg-white text-white hover:text-black text-[10.5px] font-semibold transition-all cursor-pointer shrink-0"
                  >
                    <Plus size={11} />
                    <span>Aggiungi</span>
                  </button>
                </div>

                {/* Live Widget Frame */}
                <div
                  style={{ width: dims.width, height: dims.height }}
                  className="relative flex items-center justify-center rounded-2xl overflow-hidden bg-black/25 border border-white/5"
                >
                  {renderPreviewWidget(item, activeSize)}
                </div>

                <div className="flex items-center justify-between text-[10px] text-white/40 font-mono">
                  <span>type: {item.type}</span>
                  <span>style: {item.styleId} · {activeSize.replace('x', '×')}</span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Note on unimplemented types */}
        <div className="max-w-3xl mx-auto mt-8 p-4 rounded-2xl bg-white/[0.03] border border-white/10 text-xs text-white/55 text-center">
          Nota: in <code className="text-white/80">launchme.ts</code> sono presenti altri 5 tipi segnaposto senza componente dedicato (
          <code className="text-white/80">photo</code>, <code className="text-white/80">shape_photo</code>,{' '}
          <code className="text-white/80">gif</code>, <code className="text-white/80">animations</code>,{' '}
          <code className="text-white/80">affirmation</code>) che possiamo progettare insieme.
        </div>
      </div>
    </div>,
    document.body,
  );
};
