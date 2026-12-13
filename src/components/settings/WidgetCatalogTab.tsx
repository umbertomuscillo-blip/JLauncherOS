import React, { useState } from 'react';
import { Calendar, Clock, CloudSun, Cpu, Eye, Music, Plus, Sparkles } from 'lucide-react';
import { useLauncherDispatch } from '@/context/LauncherStateContext';
import type { WidgetConfig, WidgetSize, WidgetType } from '~types';
import { WidgetShowcaseModal } from './WidgetShowcaseModal';

interface CatalogEntry {
  type: WidgetType;
  title: string;
  subtitle: string;
  category: 'Produttività' | 'Media' | 'Meteo & Sistema';
  icon: React.ReactNode;
  accent: string;
  sizes: WidgetSize[];
  styles: { id: string; label: string }[];
  defaultSize: WidgetSize;
  defaultStyle: string;
}

const CATALOG: CatalogEntry[] = [
  {
    type: 'clock',
    title: 'Orologio',
    subtitle: 'Analogico, digitale o minimale',
    category: 'Produttività',
    icon: <Clock size={16} className="text-amber-300" />,
    accent: 'from-amber-500/20 to-orange-500/10 border-amber-400/25',
    sizes: ['1x1', '2x1', '2x2'],
    styles: [
      { id: 'digital', label: 'Digitale' },
      { id: 'analog', label: 'Analogico' },
      { id: 'minimal', label: 'Minimale' },
    ],
    defaultSize: '2x1',
    defaultStyle: 'digital',
  },
  {
    type: 'calendar',
    title: 'Calendario',
    subtitle: 'Mese, agenda impegni o segretaria',
    category: 'Produttività',
    icon: <Calendar size={16} className="text-rose-300" />,
    accent: 'from-rose-500/20 to-red-500/10 border-rose-400/25',
    sizes: ['1x1', '2x1', '2x2'],
    styles: [
      { id: 'month', label: 'Mese' },
      { id: 'agenda', label: 'Agenda' },
      { id: 'secretary', label: 'Segretaria' },
    ],
    defaultSize: '2x2',
    defaultStyle: 'month',
  },
  {
    type: 'music',
    title: 'Musica & Vinile',
    subtitle: 'Giradischi o copertina full-bleed',
    category: 'Media',
    icon: <Music size={16} className="text-sky-300" />,
    accent: 'from-sky-500/20 to-indigo-500/10 border-sky-400/25',
    sizes: ['1x1', '2x1', '2x2', '4x2'],
    styles: [
      { id: 'vinyl', label: 'Vinile' },
      { id: 'cd_slot', label: 'CD Slot' },
      { id: 'full_cover', label: 'Copertina' },
      { id: 'minimal', label: 'Minimale' },
    ],
    defaultSize: '2x2',
    defaultStyle: 'vinyl',
  },
  {
    type: 'weather',
    title: 'Meteo Live',
    subtitle: 'Previsioni reali Open-Meteo',
    category: 'Meteo & Sistema',
    icon: <CloudSun size={16} className="text-cyan-300" />,
    accent: 'from-cyan-500/20 to-blue-500/10 border-cyan-400/25',
    sizes: ['1x1', '2x1', '2x2', '4x2'],
    styles: [
      { id: 'card', label: 'Card' },
      { id: 'bold', label: 'Bold' },
      { id: 'minimal', label: 'Minimale' },
    ],
    defaultSize: '2x1',
    defaultStyle: 'card',
  },
  {
    type: 'hardware',
    title: 'Apple Silicon M4',
    subtitle: 'CPU, RAM e stato termico',
    category: 'Meteo & Sistema',
    icon: <Cpu size={16} className="text-emerald-300" />,
    accent: 'from-emerald-500/20 to-teal-500/10 border-emerald-400/25',
    sizes: ['1x1', '2x1', '2x2'],
    styles: [{ id: 'default', label: 'M4 Live' }],
    defaultSize: '2x1',
    defaultStyle: 'default',
  },
  {
    type: 'pixelpet',
    title: 'Pixel Pet',
    subtitle: 'Compagno interattivo sulla Home',
    category: 'Media',
    icon: <Sparkles size={16} className="text-purple-300" />,
    accent: 'from-purple-500/20 to-fuchsia-500/10 border-purple-400/25',
    sizes: ['1x1', '2x1'],
    styles: [{ id: 'default', label: 'Pixel' }],
    defaultSize: '1x1',
    defaultStyle: 'default',
  },
];

export const WidgetCatalogTab: React.FC = () => {
  const dispatch = useLauncherDispatch();
  const [selectedSizes, setSelectedSizes] = useState<Record<string, WidgetSize>>({});
  const [selectedStyles, setSelectedStyles] = useState<Record<string, string>>({});
  const [isShowcaseOpen, setIsShowcaseOpen] = useState(false);

  const handleAdd = (entry: CatalogEntry) => {
    const size = selectedSizes[entry.type] ?? entry.defaultSize;
    const style = selectedStyles[entry.type] ?? entry.defaultStyle;
    const settings: Record<string, unknown> =
      entry.type === 'music'
        ? { style, vinylSkin: 'classic' }
        : style !== 'default'
          ? { style }
          : {};

    const widget: WidgetConfig = {
      id: `widget-${entry.type}-${Date.now()}`,
      type: entry.type,
      size,
      settings,
    };
    dispatch({ type: 'ADD_WIDGET', widget });
  };

  return (
    <div className="flex flex-col gap-3 overflow-y-auto flex-1 min-h-0 pr-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      <button
        type="button"
        onClick={() => setIsShowcaseOpen(true)}
        className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/35 text-sky-100 text-xs font-semibold transition-all cursor-pointer shrink-0"
      >
        <span className="flex items-center gap-2">
          <Eye size={14} className="text-sky-300" />
          <span>Apri Galleria Completa (Tutti i 26 Widget)</span>
        </span>
        <span className="text-[10px] px-2 py-0.5 rounded-full bg-sky-400/25 text-sky-200 font-bold">
          #1–#7
        </span>
      </button>

      <p className="text-[11px] text-white/60 leading-snug">
        Scegli stile e dimensione: lo spazio sulla Home scorre automaticamente come su iPhone.
      </p>

      <WidgetShowcaseModal isOpen={isShowcaseOpen} onClose={() => setIsShowcaseOpen(false)} />

      {CATALOG.map((entry) => {
        const activeSize = selectedSizes[entry.type] ?? entry.defaultSize;
        const activeStyle = selectedStyles[entry.type] ?? entry.defaultStyle;

        return (
          <div
            key={entry.type}
            className={`flex flex-col gap-2.5 p-3 rounded-2xl bg-gradient-to-br ${entry.accent} border`}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-black/35 border border-white/15 flex items-center justify-center shrink-0">
                  {entry.icon}
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-white truncate">{entry.title}</div>
                  <div className="text-[10px] text-white/60 truncate">{entry.subtitle}</div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => handleAdd(entry)}
                className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-white text-black text-[10.5px] font-bold hover:bg-white/90 active:scale-95 transition-all cursor-pointer shrink-0 shadow"
              >
                <Plus size={11} />
                <span>Aggiungi</span>
              </button>
            </div>

            {/* Scelta Dimensione + Stile */}
            <div className="flex items-center justify-between gap-2 flex-wrap pt-1 border-t border-white/10">
              <div className="flex items-center gap-1">
                {entry.sizes.map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => setSelectedSizes((prev) => ({ ...prev, [entry.type]: sz }))}
                    className={`px-2 py-0.5 rounded-full text-[9.5px] font-bold transition-all cursor-pointer ${
                      activeSize === sz
                        ? 'bg-white/25 text-white border border-white/40'
                        : 'bg-black/25 text-white/55 hover:text-white border border-white/10'
                    }`}
                  >
                    {sz.replace('x', '×')}
                  </button>
                ))}
              </div>

              {entry.styles.length > 1 && (
                <div className="flex items-center gap-1">
                  {entry.styles.map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setSelectedStyles((prev) => ({ ...prev, [entry.type]: st.id }))}
                      className={`px-2 py-0.5 rounded-full text-[9.5px] font-medium transition-all cursor-pointer ${
                        activeStyle === st.id
                          ? 'bg-sky-400/30 text-sky-200 border border-sky-400/50'
                          : 'bg-black/25 text-white/55 hover:text-white border border-white/10'
                      }`}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
};
