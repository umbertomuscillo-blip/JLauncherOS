import React, { useState } from 'react';
import { motion } from 'framer-motion';
import {
  Check,
  CloudRain,
  Eye,
  EyeOff,
  Image,
  Layers,
  LayoutGrid,
  Music,
  Palette,
  Sliders,
  Sparkles,
  Sun,
  Video,
  X,
  Zap,
} from 'lucide-react';
import type {
  GlassMode,
  IconAppearance,
  ThemeAndWallpaperConfig,
  UiTheme,
  WallpaperType,
} from '~types';
import { useIPCBridge } from '@/context/IPCBridgeContext';
import { useLauncherDispatch, useLauncherState } from '@/context/LauncherStateContext';
import { setDesktopDockMode, type DesktopDockMode } from '@/services/tauriBridge';
import { useNightLabV2Store, type EdgeLedMode } from '@/stores/useNightLabV2Store';
import { WidgetCatalogTab } from './WidgetCatalogTab';

const PRESET_TINT_COLORS = [
  { name: 'Apple Blue', hex: '#007AFF' },
  { name: 'Purple', hex: '#5856D6' },
  { name: 'Pink', hex: '#FF2D55' },
  { name: 'Orange', hex: '#FF9500' },
  { name: 'Yellow', hex: '#FFCC00' },
  { name: 'Green', hex: '#34C759' },
  { name: 'Mint', hex: '#00C7BE' },
  { name: 'Cyan', hex: '#32ADE6' },
  { name: 'Graphite', hex: '#8E8E93' },
  { name: 'Midnight', hex: '#1C1C1E' },
];

export const ThemeSettingsModal: React.FC = () => {
  const dispatch = useLauncherDispatch();
  const { call } = useIPCBridge();
  const { isThemeModalOpen, theme } = useLauncherState();
  const edgeLed = useNightLabV2Store((s) => s.edgeLed);
  const setEdgeLed = useNightLabV2Store((s) => s.setEdgeLed);

  const [activeTab, setActiveTab] = useState<'theme' | 'icons' | 'wallpaper' | 'widgets'>('widgets');
  const [pinterestStatus, setPinterestStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [pinterestError, setPinterestError] = useState<string | null>(null);
  const [desktopDockMode, setDesktopDockModeState] = useState<DesktopDockMode>(() => {
    const raw = localStorage.getItem('jlauncheros_desktop_dock_mode');
    return raw === 'always' || raw === 'autohide' ? raw : 'off';
  });
  const [hideMacosDock, setHideMacosDock] = useState<boolean>(() => {
    const raw = localStorage.getItem('jlauncheros_hide_macos_dock');
    return raw === null ? true : raw === 'true';
  });

  const applyDesktopDock = (nextMode: DesktopDockMode, nextHideMacos: boolean) => {
    setDesktopDockModeState(nextMode);
    setHideMacosDock(nextHideMacos);
    localStorage.setItem('jlauncheros_desktop_dock_mode', nextMode);
    localStorage.setItem('jlauncheros_hide_macos_dock', String(nextHideMacos));
    void setDesktopDockMode(nextMode, nextHideMacos);
  };

  if (!isThemeModalOpen) return null;

  const handleClose = () => {
    dispatch({ type: 'SET_THEME_MODAL_OPEN', open: false });
  };

  const handleUpdate = (patch: Partial<ThemeAndWallpaperConfig>) => {
    dispatch({ type: 'UPDATE_THEME', patch });
  };

  return (
    <div
      onClick={handleClose}
      className="fixed inset-0 z-40 bg-black/20"
    >
      <motion.aside
        role="dialog"
        aria-label="Personalizzazione Tema, Sfondo & Widget"
        aria-labelledby="theme-modal-title"
        onClick={(e) => e.stopPropagation()}
        initial={{ x: 430, opacity: 0 }}
        animate={{ x: 0, opacity: 1 }}
        exit={{ x: 430, opacity: 0 }}
        transition={{ type: 'spring', stiffness: 320, damping: 32 }}
        className="fixed top-14 right-4 bottom-4 w-[400px] max-w-[calc(100vw-2rem)] z-50 ios27-sheet flex flex-col gap-4 p-5 text-white select-none overflow-hidden shadow-2xl shadow-black/70"
      >
      {/* Header */}
      <div className="flex items-center justify-between border-b border-white/10 pb-3 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <Palette size={18} strokeWidth={1.75} className="text-sky-300 shrink-0" />
          <h2 id="theme-modal-title" className="text-sm font-semibold truncate">
            Tema, Sfondo & Widget
          </h2>
        </div>
        <button
          type="button"
          onClick={handleClose}
          aria-label="Chiudi"
          className="ios27-pill p-1 text-white/50 hover:text-white cursor-pointer"
        >
          <X size={16} strokeWidth={1.75} />
        </button>
      </div>

      {/* Tab Navigation */}
      <div className="ios27-card grid grid-cols-4 gap-1 p-1 text-[11px] font-medium shrink-0">
        <button
          type="button"
          onClick={() => setActiveTab('widgets')}
          className={`ios27-pill flex items-center justify-center gap-1 py-1.5 cursor-pointer ${
            activeTab === 'widgets' ? 'ios27-pill--active' : 'text-white/60 hover:text-white'
          }`}
        >
          <LayoutGrid size={12} strokeWidth={1.75} />
          <span>Widget</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('theme')}
          className={`ios27-pill flex items-center justify-center gap-1 py-1.5 cursor-pointer ${
            activeTab === 'theme' ? 'ios27-pill--active' : 'text-white/60 hover:text-white'
          }`}
        >
          <Sparkles size={12} strokeWidth={1.75} />
          <span>Tema</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('icons')}
          className={`ios27-pill flex items-center justify-center gap-1 py-1.5 cursor-pointer ${
            activeTab === 'icons' ? 'ios27-pill--active' : 'text-white/60 hover:text-white'
          }`}
        >
          <Layers size={12} strokeWidth={1.75} />
          <span>Icone</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('wallpaper')}
          className={`ios27-pill flex items-center justify-center gap-1 py-1.5 cursor-pointer ${
            activeTab === 'wallpaper' ? 'ios27-pill--active' : 'text-white/60 hover:text-white'
          }`}
        >
          <Image size={12} strokeWidth={1.75} />
          <span>Sfondo</span>
        </button>
      </div>

      {/* Contenuto Tab 0: Catalogo Widget */}
      {activeTab === 'widgets' && <WidgetCatalogTab />}

      {/* Contenuto Tab 1: Tema & Vetro */}
      {activeTab === 'theme' && (
        <div className="flex flex-col gap-5 overflow-y-auto flex-1 min-h-0 pr-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {/* Scelta Liquid Glass vs Flat */}
            <div className="flex flex-col gap-2">
              <span className="text-xs font-semibold text-white/80">Stile Interfaccia:</span>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => handleUpdate({ uiTheme: 'liquid_glass' as UiTheme })}
                  className={`ios27-card flex flex-col items-start gap-1 p-3.5 text-left transition-all cursor-pointer ${
                    theme.uiTheme === 'liquid_glass'
                      ? 'bg-[#0a84ff]/20 border border-[#0a84ff]/40 shadow-md'
                      : 'hover:bg-white/10'
                  }`}
                >
                  <span className="text-xs font-semibold text-white">Liquid Glass (macOS Tahoe)</span>
                  <span className="text-[11px] text-white/50">
                    Vetro ad alta rifrazione con riflessi dinamici e profondità tridimensionale.
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => handleUpdate({ uiTheme: 'flat' as UiTheme })}
                  className={`ios27-card flex flex-col items-start gap-1 p-3.5 text-left transition-all cursor-pointer ${
                    theme.uiTheme === 'flat'
                      ? 'bg-[#0a84ff]/20 border border-[#0a84ff]/40 shadow-md'
                      : 'hover:bg-white/10'
                  }`}
                >
                  <span className="text-xs font-semibold text-white">Flat Minimal</span>
                  <span className="text-[11px] text-white/50">
                    Design solido e opaco privo di rifrazioni, ideale per massima sobrietà.
                  </span>
                </button>
              </div>
            </div>

            {/* Modalità Vetro: Clear vs Tinted */}
            {theme.uiTheme === 'liquid_glass' && (
              <div className="flex flex-col gap-2">
                <span className="text-xs font-semibold text-white/80">Modalità Vetro:</span>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => handleUpdate({ glassMode: 'clear' as GlassMode })}
                    className={`ios27-card p-3 text-left transition-all cursor-pointer ${
                      theme.glassMode === 'clear'
                        ? 'bg-[#0a84ff]/20 border border-[#0a84ff]/40'
                        : 'hover:bg-white/10'
                    }`}
                  >
                    <span className="text-xs font-semibold block text-white">Clear Glass</span>
                    <span className="text-[11px] text-white/50">Vetro neutro trasparente ad altissima purezza.</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleUpdate({ glassMode: 'tinted' as GlassMode })}
                    className={`ios27-card p-3 text-left transition-all cursor-pointer ${
                      theme.glassMode === 'tinted'
                        ? 'bg-[#0a84ff]/20 border border-[#0a84ff]/40'
                        : 'hover:bg-white/10'
                    }`}
                  >
                    <span className="text-xs font-semibold block text-white">Tinted Glass</span>
                    <span className="text-[11px] text-white/50">Vetro colorato armonizzato con la sfumatura HEX.</span>
                  </button>
                </div>
              </div>
            )}

            {/* Selezione Colore Tinted */}
            {theme.glassMode === 'tinted' && (
              <div className="ios27-card flex flex-col gap-2.5 p-3.5">
                <span className="text-xs font-semibold text-white/80">Sfumatura Vetro Personalizzata:</span>
                <div className="flex flex-wrap gap-2">
                  {PRESET_TINT_COLORS.map((c) => (
                    <button
                      key={c.hex}
                      type="button"
                      onClick={() => handleUpdate({ glassTintColorHex: c.hex })}
                      style={{ backgroundColor: c.hex }}
                      className={`w-7 h-7 rounded-full flex items-center justify-center cursor-pointer transition-transform hover:scale-110 ${
                        theme.glassTintColorHex?.toLowerCase() === c.hex.toLowerCase()
                          ? 'ring-2 ring-white ring-offset-2 ring-offset-neutral-900'
                          : ''
                      }`}
                      aria-label={c.name}
                    >
                      {theme.glassTintColorHex?.toLowerCase() === c.hex.toLowerCase() && (
                        <Check size={14} className="text-white drop-shadow" />
                      )}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-3 mt-1">
                  <input
                    type="color"
                    value={theme.glassTintColorHex || '#007AFF'}
                    onChange={(e) => handleUpdate({ glassTintColorHex: e.target.value })}
                    className="w-8 h-8 rounded-lg cursor-pointer bg-transparent border-0"
                    aria-label="Colore personalizzato"
                  />
                  <input
                    type="text"
                    value={theme.glassTintColorHex || '#007AFF'}
                    onChange={(e) => handleUpdate({ glassTintColorHex: e.target.value })}
                    className="flex-1 px-3 py-1.5 text-xs rounded-xl bg-white/10 border border-white/15 focus:outline-none focus:border-[#0a84ff] font-mono"
                  />
                </div>
              </div>
            )}
            {/* Striscia LED Perimetrale a Ritmo di Musica (#9) */}
            <div className="ios27-card flex flex-col gap-2.5 p-3.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-white">Striscia LED Margine Schermo (Musica)</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={edgeLed.enabled}
                  onClick={() => setEdgeLed({ enabled: !edgeLed.enabled })}
                  className={`relative w-10 h-5 rounded-full transition-colors cursor-pointer ${
                    edgeLed.enabled ? 'bg-[#0a84ff]' : 'bg-white/20'
                  }`}
                >
                  <span
                    className={`block w-3.5 h-3.5 rounded-full bg-white shadow transition-transform ${
                      edgeLed.enabled ? 'translate-x-5' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>
              {edgeLed.enabled && (
                <>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: 'ambilight', label: 'Ambilight' },
                        { id: 'rainbow', label: 'Arcobaleno' },
                        { id: 'dual_pulse', label: 'Dual Pulse' },
                        { id: 'breathing', label: 'Respiro' },
                        { id: 'bass_strobe', label: 'Strobo Bassi' },
                      ] as Array<{ id: EdgeLedMode; label: string }>
                    ).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setEdgeLed({ mode: m.id })}
                        className={`ios27-pill py-1 px-2 text-[10px] font-medium cursor-pointer ${
                          edgeLed.mode === m.id ? 'ios27-pill--active' : 'text-white/60 hover:text-white'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center gap-3 pt-1 text-[11px] text-white/75">
                    <label className="flex items-center gap-1.5">
                      <span>C1</span>
                      <input
                        type="color"
                        value={edgeLed.colorPrimary}
                        onChange={(e) => setEdgeLed({ colorPrimary: e.target.value })}
                        className="w-6 h-6 rounded bg-transparent cursor-pointer"
                      />
                    </label>
                    <label className="flex items-center gap-1.5">
                      <span>C2</span>
                      <input
                        type="color"
                        value={edgeLed.colorSecondary}
                        onChange={(e) => setEdgeLed({ colorSecondary: e.target.value })}
                        className="w-6 h-6 rounded bg-transparent cursor-pointer"
                      />
                    </label>
                    <label className="flex-1 flex items-center gap-1.5">
                      <span className="tabular-nums">{edgeLed.intensity}%</span>
                      <input
                        type="range"
                        min={10}
                        max={100}
                        value={edgeLed.intensity}
                        onChange={(e) => setEdgeLed({ intensity: Number(e.target.value) })}
                        className="flex-1 h-1 accent-[#0a84ff] cursor-pointer"
                      />
                    </label>
                  </div>
                </>
              )}
            </div>

            {/* Dock Liquid Glass sulla Scrivania Reale */}
            <div className="ios27-card flex flex-col gap-2.5 p-3.5">
              <span className="text-xs font-semibold text-white">Dock Liquid Glass sulla Scrivania</span>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: 'off', label: 'Disattivata' },
                    { id: 'always', label: 'Sempre visibile' },
                    { id: 'autohide', label: 'Al passaggio' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => applyDesktopDock(opt.id, hideMacosDock)}
                    className={`ios27-pill py-1.5 px-2 text-[10.5px] font-medium cursor-pointer ${
                      desktopDockMode === opt.id ? 'ios27-pill--active' : 'text-white/60 hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <div className="flex items-center justify-between pt-1">
                <span className="text-[11px] text-white/60">Nascondi Dock di macOS quando attiva</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={hideMacosDock}
                  onClick={() => applyDesktopDock(desktopDockMode, !hideMacosDock)}
                  className={`relative w-10 h-5 rounded-full transition-colors cursor-pointer ${
                    hideMacosDock ? 'bg-[#0a84ff]' : 'bg-white/20'
                  }`}
                >
                  <span
                    className={`block w-3.5 h-3.5 rounded-full bg-white shadow transition-transform ${
                      hideMacosDock ? 'translate-x-5' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Contenuto Tab 2: Icone & Prestazioni */}
        {activeTab === 'icons' && (
          <div className="flex flex-col gap-5 overflow-y-auto max-h-[50vh] pr-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {/* Stile Aspetto Icone */}
            <div className="flex flex-col gap-2">
              <span className="text-xs font-semibold text-white/80">Aspetto delle Icone di Sistema:</span>
              <div className="grid grid-cols-3 gap-2">
                {(['light', 'dark', 'chrome'] as IconAppearance[]).map((app) => {
                  const normalizedCurrent =
                    theme.iconAppearance === 'dark' || theme.iconAppearance === 'chrome'
                      ? theme.iconAppearance
                      : 'light';
                  const label =
                    app === 'chrome' ? 'Cromato AMOLED' : app === 'dark' ? 'Scuro' : 'Base';
                  return (
                    <button
                      key={app}
                      type="button"
                      onClick={() => handleUpdate({ iconAppearance: app })}
                      className={`ios27-pill py-2.5 px-3 text-xs font-medium cursor-pointer ${
                        normalizedCurrent === app
                          ? 'ios27-pill--active'
                          : 'text-white/60 hover:text-white'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
              <span className="text-[11px] text-white/50">
                La modalità Cromato AMOLED usa i 39 pack scuri metallizzati scaricati e converte automaticamente le altre app Mac.
              </span>
            </div>

            {/* Ricerca Stili Icone su Pinterest via JARVIS */}
            <div className="ios27-card flex flex-col gap-2.5 p-3.5">
              <div className="flex items-center justify-between gap-3">
                <div className="flex flex-col gap-0.5">
                  <div className="flex items-center gap-1.5">
                    <Sparkles size={14} strokeWidth={1.75} className="text-sky-300" />
                    <span className="text-xs font-semibold text-white">Ricerca Icon Pack su Pinterest</span>
                  </div>
                  <span className="text-[11px] text-white/50">
                    Delega al nodo JARVIS / ASUS la ricerca su Pinterest di nuovi stili icona (Chrome AMOLED, Ceramic 3D, Translucent Glass).
                  </span>
                </div>
              </div>
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={pinterestStatus === 'sending'}
                  onClick={async () => {
                    setPinterestStatus('sending');
                    setPinterestError(null);
                    try {
                      await call('system.addAsusNightTask', {
                        task: 'Ricerca su Pinterest nuovi icon pack per JLauncherOS (Chrome AMOLED, Ceramic 3D, Translucent Glass) e cataloga i riferimenti in Idea Vault',
                        priority: 'NORMAL',
                      });
                      setPinterestStatus('sent');
                    } catch (err) {
                      const msg = err instanceof Error ? err.message : String(err);
                      setPinterestError(msg);
                      setPinterestStatus('error');
                    }
                  }}
                  className="ios27-pill ios27-pill--active px-3 py-2 text-xs font-medium cursor-pointer disabled:opacity-50"
                >
                  {pinterestStatus === 'sending'
                    ? 'Invio a JARVIS...'
                    : 'Cerca Stili Icone su Pinterest (JARVIS)'}
                </button>
                {pinterestStatus === 'sent' && (
                  <span className="text-[11px] font-medium text-emerald-300">
                    Inviato a JARVIS / ASUS
                  </span>
                )}
                {pinterestStatus === 'error' && (
                  <span className="text-[11px] font-medium text-rose-300">
                    Errore invio{pinterestError ? `: ${pinterestError}` : ''}
                  </span>
                )}
              </div>
            </div>

            {/* Ottimizzazione GPU M4 */}
            <div className="ios27-card flex items-center justify-between p-3.5">
              <div className="flex flex-col gap-0.5">
                <div className="flex items-center gap-1.5">
                  <Zap size={14} strokeWidth={1.75} className="text-sky-300" />
                  <span className="text-xs font-semibold text-white">Ottimizzazione GPU Apple Silicon M4</span>
                </div>
                <span className="text-[11px] text-white/50 max-w-sm">
                  Disattiva il calcolo del vetro trasparente sotto le singole icone per alleggerire la GPU.
                </span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={theme.disableGlassOnIconsForGpu}
                onClick={() =>
                  handleUpdate({ disableGlassOnIconsForGpu: !theme.disableGlassOnIconsForGpu })
                }
                className={`w-11 h-6 rounded-full transition-colors relative cursor-pointer ${
                  theme.disableGlassOnIconsForGpu ? 'bg-[#0a84ff]' : 'bg-white/20'
                }`}
              >
                <div
                  className={`w-5 h-5 rounded-full bg-white shadow-md transition-transform absolute top-0.5 left-0.5 ${
                    theme.disableGlassOnIconsForGpu ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            {/* Dimensione Icone Slider & Preset Rapidi */}
            <div className="ios27-card flex flex-col gap-2.5 p-3.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <Sliders size={14} strokeWidth={1.75} className="text-sky-300" />
                  <span className="text-xs font-semibold text-white">Dimensione Icone Griglia</span>
                </div>
                <span className="text-xs font-mono text-white/70 tabular-nums">{theme.iconSizePx}px</span>
              </div>

              {/* 3 Preset Rapidi Dimensioni */}
              <div className="grid grid-cols-3 gap-2">
                {[
                  { label: 'Compatte', px: 64 },
                  { label: 'Standard', px: 84 },
                  { label: 'Grandi', px: 96 },
                ].map((preset) => (
                  <button
                    key={preset.px}
                    type="button"
                    onClick={() => handleUpdate({ iconSizePx: preset.px })}
                    className={`ios27-pill py-1.5 px-2 text-xs font-medium cursor-pointer text-center ${
                      theme.iconSizePx === preset.px
                        ? 'ios27-pill--active'
                        : 'text-white/60 hover:text-white'
                    }`}
                  >
                    <span>{preset.label}</span>
                    <span className="block text-[10px] text-white/50 tabular-nums">{preset.px}px</span>
                  </button>
                ))}
              </div>

              <input
                type="range"
                min={60}
                max={110}
                step={2}
                value={theme.iconSizePx}
                onChange={(e) => handleUpdate({ iconSizePx: Number(e.target.value) })}
                className="w-full accent-[#0a84ff] cursor-pointer"
              />
            </div>

            {/* Toggle Titoli App */}
            <div className="ios27-card flex items-center justify-between p-3.5">
              <div className="flex items-center gap-2">
                {theme.hideAppTitles ? <EyeOff size={16} strokeWidth={1.75} /> : <Eye size={16} strokeWidth={1.75} />}
                <span className="text-xs font-semibold text-white">Nascondi Titoli sotto le Icone</span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={theme.hideAppTitles}
                onClick={() => handleUpdate({ hideAppTitles: !theme.hideAppTitles })}
                className={`w-11 h-6 rounded-full transition-colors relative cursor-pointer ${
                  theme.hideAppTitles ? 'bg-[#0a84ff]' : 'bg-white/20'
                }`}
              >
                <div
                  className={`w-5 h-5 rounded-full bg-white shadow-md transition-transform absolute top-0.5 left-0.5 ${
                    theme.hideAppTitles ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
          </div>
        )}

        {/* Contenuto Tab 3: Wallpaper Engine */}
        {activeTab === 'wallpaper' && (
          <div className="flex flex-col gap-5 overflow-y-auto max-h-[50vh] pr-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {/* Scelta Tipo Sfondo */}
            <div className="flex flex-col gap-2">
              <span className="text-xs font-semibold text-white/80">Tipo di Sfondo:</span>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {[
                  { id: 'static', label: 'Statico', icon: <Image size={14} strokeWidth={1.75} /> },
                  { id: 'dynamic_heic', label: 'Giorno / Notte', icon: <Sun size={14} strokeWidth={1.75} /> },
                  { id: 'live_video', label: 'Live Video', icon: <Video size={14} strokeWidth={1.75} /> },
                  { id: 'dynamic_sun', label: 'Sole Dinamico', icon: <Sun size={14} strokeWidth={1.75} /> },
                  { id: 'dynamic_weather', label: 'Meteo Dinamico', icon: <CloudRain size={14} strokeWidth={1.75} /> },
                  { id: 'spotify_album', label: 'Album Spotify', icon: <Music size={14} strokeWidth={1.75} /> },
                ].map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() =>
                      handleUpdate({
                        wallpaper: {
                          ...theme.wallpaper,
                          type: item.id as WallpaperType,
                        },
                      })
                    }
                    className={`ios27-card flex items-center justify-center gap-1.5 p-3 text-xs font-medium transition-all cursor-pointer ${
                      theme.wallpaper.type === item.id
                        ? 'bg-[#0a84ff]/20 border border-[#0a84ff]/40 text-white shadow-md'
                        : 'text-white/60 hover:text-white hover:bg-white/10'
                    }`}
                  >
                    {item.icon}
                    <span>{item.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Dettagli & Indicatore del Wallpaper Selezionato */}
            <div className="ios27-card p-3 text-xs text-white/70">
              {theme.wallpaper.type === 'spotify_album' && (
                <div className="flex flex-col gap-2.5">
                  <span className="font-semibold text-sky-300">Album Glow (stile VoxelWall / Apple Music):</span>
                  <span className="text-[11px] text-white/60">
                    Adatta in tempo reale lo sfondo ai colori della copertina in riproduzione con fallback automatico quando la musica è in pausa.
                  </span>
                  <div className="flex items-center justify-between gap-3 pt-1">
                    <span className="text-[10.5px] text-white/75 shrink-0">Velocità Glow</span>
                    <input
                      type="range"
                      min={0}
                      max={3}
                      step={0.5}
                      defaultValue={Number(localStorage.getItem('jlauncheros_spotify_glow_speed') ?? 1.5)}
                      onChange={(e) => {
                        localStorage.setItem('jlauncheros_spotify_glow_speed', e.target.value);
                        window.dispatchEvent(new CustomEvent('jlauncheros:wallpaper-glow'));
                      }}
                      className="w-40 accent-sky-400 cursor-pointer h-1.5"
                    />
                  </div>
                </div>
              )}
              {theme.wallpaper.type === 'dynamic_weather' && (
                <div className="flex flex-col gap-1">
                  <span className="font-semibold text-sky-300">Meteo Dinamico a Doppio Livello:</span>
                  <span className="text-[11px] text-white/60">
                    Atmosfera a tutto schermo con fulmini soffusi e particelle aeree, unite a gocce realistiche che scivolano e colano sul vetro Liquid Glass.
                  </span>
                </div>
              )}
              {theme.wallpaper.type === 'live_video' && (
                <div className="flex flex-col gap-1">
                  <span className="font-semibold text-emerald-400">Live Video Engine:</span>
                  <span className="text-[11px] text-white/60">
                    Sfondo video ad alta definizione rigorosamente muto (nessuna traccia sonora) con accelerazione hardware Apple Silicon e Zero-Resource Pause a launcher nascosto.
                  </span>
                </div>
              )}
              {theme.wallpaper.type === 'dynamic_sun' && (
                <div className="flex flex-col gap-1">
                  <span className="font-semibold text-sky-300">Arco Solare Dinamico:</span>
                  <span className="text-[11px] text-white/60">
                    Calcolo astronomico locale dell'arco solare dall'alba al tramonto, con transizione automatica alla notte stellata e luce lunare.
                  </span>
                </div>
              )}
              {theme.wallpaper.type === 'dynamic_heic' && (
                <div className="flex flex-col gap-1">
                  <span className="font-semibold text-sky-300">macOS Dynamic Day / Night:</span>
                  <span className="text-[11px] text-white/60">
                    Gradiente cosmico con transizione oraria giorno/notte sincronizzata all'orologio di sistema.
                  </span>
                </div>
              )}
              {theme.wallpaper.type === 'static' && (
                <div className="flex flex-col gap-1">
                  <span className="font-semibold text-neutral-300">Immagine Statica:</span>
                  <span className="text-[11px] text-white/60">
                    Immagine fissa ad alta fedeltà con sfocatura regolabile e riflessi Liquid Glass.
                  </span>
                </div>
              )}
            </div>

            {/* Percorso File per Static o Live Video */}
            {(theme.wallpaper.type === 'static' || theme.wallpaper.type === 'live_video') && (
              <div className="ios27-card flex flex-col gap-2 p-3.5">
                <label htmlFor="wallpaper-path-input" className="text-xs font-semibold text-white/80">
                  Percorso file locale o URL video/immagine:
                </label>
                <input
                  id="wallpaper-path-input"
                  type="text"
                  placeholder="/Users/.../wallpaper.jpg o .mp4"
                  value={theme.wallpaper.filePath || ''}
                  onChange={(e) =>
                    handleUpdate({
                      wallpaper: {
                        ...theme.wallpaper,
                        filePath: e.target.value.trim() || undefined,
                      },
                    })
                  }
                  className="w-full px-3 py-2 text-xs rounded-xl bg-white/10 border border-white/15 focus:outline-none focus:border-[#0a84ff] font-mono"
                />
              </div>
            )}

            {/* Slider Wallpaper Blur */}
            <div className="ios27-card flex flex-col gap-2 p-3.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-white">Intensità Sfocatura Sfondo (Blur)</span>
                <span className="text-xs font-mono text-white/70 tabular-nums">{theme.wallpaper.blurIntensity}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={2}
                value={theme.wallpaper.blurIntensity}
                onChange={(e) =>
                  handleUpdate({
                    wallpaper: {
                      ...theme.wallpaper,
                      blurIntensity: Number(e.target.value),
                    },
                  })
                }
                className="w-full accent-[#0a84ff] cursor-pointer"
              />
              <span className="text-[11px] text-white/40">
                Regola la sfocatura dello sfondo per garantire la massima leggibilità delle icone.
              </span>
            </div>
          </div>
        )}

        {/* Footer */}
        <div className="flex items-center justify-end pt-3 border-t border-white/10 shrink-0">
          <button
            type="button"
            onClick={handleClose}
            className="px-5 py-1.5 text-xs font-semibold rounded-full bg-[#0a84ff] hover:bg-[#0a84ff]/90 text-white shadow-md shadow-[#0a84ff]/20 transition-colors cursor-pointer"
          >
            Fatto
          </button>
        </div>
      </motion.aside>
    </div>
  );
};

export default ThemeSettingsModal;
