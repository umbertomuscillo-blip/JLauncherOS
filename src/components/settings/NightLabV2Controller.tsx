import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Check,
  CloudSun,
  Disc3,
  ExternalLink,
  FolderDown,
  Headphones,
  Layers,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  X,
  Zap,
} from 'lucide-react';
import {
  useNightLabV2Store,
  type BinauralRoomId,
  type EdgeLedMode,
  type HeadphoneEqPresetId,
  type NightLabV2FeatureFlags,
  type Transition3DStyleId,
} from '@/stores/useNightLabV2Store';
import { useVisibilityPause } from '@/context/VisibilityPauseContext';
import { useIPCBridge } from '@/context/IPCBridgeContext';
import { useSystemMediaStore } from '@/stores/useSystemMediaStore';
import { useDominantColors } from '@/components/music/useDominantColors';

const EDGE_LED_MODES: Array<{ id: EdgeLedMode; label: string }> = [
  { id: 'ambilight', label: 'Ambilight Cover' },
  { id: 'rainbow', label: 'Arcobaleno LED' },
  { id: 'dual_pulse', label: 'Dual Pulse' },
  { id: 'breathing', label: 'Respiro Morbido' },
  { id: 'bass_strobe', label: 'Strobo Bassi' },
];

const TRANSITION_3D_LIST: Array<{ id: Transition3DStyleId; label: string; desc: string }> = [
  { id: 'cube', label: '1. Cubo 3D', desc: 'Rotazione prospettica sulle facce del cubo' },
  { id: 'book', label: '2. Sfoglia Libro', desc: 'Apertura pagina con cerniera laterale' },
  { id: 'flip', label: '3. Card Flip 180°', desc: 'Capovolgimento centrale asse Y' },
  { id: 'accordion', label: '4. Fisarmonica', desc: 'Compressione ed espansione elastica' },
  { id: 'cylinder', label: '5. Cilindro', desc: 'Giostra concava TouchWiz x2' },
  { id: 'deck', label: '6. Mazzo Carte', desc: 'Scorrimento stratificato con zoom' },
  { id: 'windmill', label: '7. Mulino', desc: 'Rotazione angolare con perno inferiore' },
  { id: 'parallax', label: '8. Parallax Zoom', desc: 'Salto iper-spaziale tra livelli Z' },
];

const BINAURAL_ROOMS: Array<{ id: BinauralRoomId; label: string }> = [
  { id: 'studio', label: '🎧 Studio 4K' },
  { id: 'living', label: '🛋️ Living Room' },
  { id: 'cinema', label: '🎬 Cinema' },
  { id: 'club', label: '🔊 Club' },
  { id: 'arena', label: '🏟️ Arena' },
  { id: 'car', label: '🚗 Car Audio' },
];

const EQ_PRESETS: HeadphoneEqPresetId[] = ['Studio 4K', 'Bass Boost', 'Vocal', 'Harman', 'Late Night'];

/**
 * Motore Globale V2:
 * 1. Inietta il vero filtro ottico SVG `<feDisplacementMap>` (Louis Raillé / Muhammad Ali 16KB Glass)
 * 2. Renderizza il Canvas a 60 FPS VoxelWall Audio-Reactive Screen Glow & Particles
 * 3. Mostra il pannello di controllo rapido per testare ogni singola novità e cliccare
 *    "✅ Approva V2" oppure "↩️ Torna a V1 Originale".
 */
export const NightLabV2Controller: React.FC = () => {
  const {
    enabled,
    approvalStatus,
    inspectorOpen,
    transition3DStyle,
    binauralRoom,
    headphoneEqPreset,
    features,
    edgeLed,
    setEnabled,
    setInspectorOpen,
    setTransition3DStyle,
    setBinauralRoom,
    setHeadphoneEqPreset,
    setEdgeLed,
    toggleFeature,
    approveV2,
    rejectV2,
  } = useNightLabV2Store();

  const { isAnimationPaused } = useVisibilityPause();
  const { subscribe } = useIPCBridge();
  const mediaInfo = useSystemMediaStore((s) => s.mediaInfo);
  const isPlaying = mediaInfo?.state === 'playing';
  const palette = useDominantColors(mediaInfo?.artworkUrl);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const ledPulseRef = useRef<number>(0);
  const [ledEnergy, setLedEnergy] = useState<number>(0.35);
  const [hueOffset, setHueOffset] = useState<number>(0);

  // Ascolto spettro bassi dal daemon Python quando disponibile
  useEffect(() => {
    if (!edgeLed.enabled || isAnimationPaused) return;
    const unsub = subscribe('event.iot.audioSpectrum', (params: { bass?: number; energy?: number }) => {
      const val = Number(params?.bass ?? params?.energy ?? 0);
      if (Number.isFinite(val)) {
        ledPulseRef.current = Math.max(0.1, Math.min(1, val));
      }
    });
    return () => unsub();
  }, [edgeLed.enabled, isAnimationPaused, subscribe]);

  // Loop leggero per striscia LED perimetrale a ritmo di musica (#9)
  useEffect(() => {
    if (!edgeLed.enabled || isAnimationPaused) return;
    if (!isPlaying && edgeLed.mode !== 'rainbow' && edgeLed.mode !== 'breathing') {
      setLedEnergy(0.22);
      return;
    }
    let rafId = 0;
    let lastTick = 0;
    const tick = (now: number) => {
      if (now - lastTick >= 45) {
        lastTick = now;
        const beatFreq = edgeLed.mode === 'bass_strobe' ? 0.011 : 0.0045;
        const synthBeat = isPlaying
          ? 0.45 + 0.55 * Math.pow(Math.max(0, Math.sin(now * beatFreq)), 2)
          : 0.28 + 0.16 * Math.sin(now * 0.002);
        const target = ledPulseRef.current > 0.05 ? ledPulseRef.current : synthBeat;
        ledPulseRef.current *= 0.85;
        const reactFactor = edgeLed.reactivity / 100;
        setLedEnergy(0.2 + target * (0.25 + reactFactor * 0.75));
        if (edgeLed.mode === 'rainbow') {
          setHueOffset((now * 0.05) % 360);
        }
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [edgeLed.enabled, edgeLed.mode, edgeLed.reactivity, isPlaying, isAnimationPaused]);

  // Canvas 60 FPS VoxelWall Ambient Particles quando V2 è attiva (pausato quando nascosto)
  useEffect(() => {
    if (!enabled || !features.voxelVerseV2 || isAnimationPaused) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId = 0;
    const w = (canvas.width = window.innerWidth);
    const h = (canvas.height = window.innerHeight);

    const particles = Array.from({ length: 28 }, (_, i) => ({
      x: (i * 137) % w,
      y: (i * 89) % h,
      r: 1.5 + (i % 3) * 1.1,
      vx: 0.35 + (i % 3) * 0.2,
      vy: -0.25 - (i % 4) * 0.18,
      color: i % 2 === 0 ? '#38bdf8' : '#34d399',
    }));

    const render = () => {
      ctx.clearRect(0, 0, w, h);
      for (const p of particles) {
        p.x = (p.x + p.vx + w) % w;
        p.y = (p.y + p.vy + h) % h;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = p.color;
        ctx.globalAlpha = 0.28;
        ctx.fill();
      }
      animId = requestAnimationFrame(render);
    };
    animId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(animId);
  }, [enabled, features.voxelVerseV2]);

  const featureItems: Array<{
    key: keyof NightLabV2FeatureFlags;
    title: string;
    desc: string;
    reel: string;
    icon: React.ReactNode;
  }> = [
    {
      key: 'transitions3d',
      title: '1. 8 Transizioni 3D Cambio Pagina (TouchWiz x2)',
      desc: 'Cubo 3D, Sfoglia Libro, Card Flip 180°, Fisarmonica, Cilindro, Mazzo, Mulino, Parallax.',
      reel: 'Canopy Mac + TouchWiz 3D',
      icon: <Layers size={15} className="text-sky-300" />,
    },
    {
      key: 'opticalLiquidGlass',
      title: '2. Vero Liquid Glass Ottico SVG + RGB Edge Split',
      desc: 'Rifrazione reale feDisplacementMap + bordi speculari 0.75px (zero CSS blur piatto).',
      reel: 'Louis Raillé + Muhammad Ali 16KB',
      icon: <Sparkles size={15} className="text-emerald-300" />,
    },
    {
      key: 'voxelVerseV2',
      title: '3. VoxelVerse Lyrics (CASCADE, Starboy, Prism, Matrix) + Vinyl Stack',
      desc: 'Parole a scaletta 120 FPS, Lumn Ambient Edge Glow, Fensy 3D Vinyl Stack (SURGE rimosso).',
      reel: 'VoxelWall/VoxelVerse + Verci + Fensy',
      icon: <Disc3 size={15} className="text-amber-300" />,
    },
    {
      key: 'radialPocketShelf',
      title: '4. Pocket Shelf Menu Radiale Launchy + Zona Cmd+C',
      desc: 'Ruota circolare 6 azioni attorno al file + conversione PDF/TXT/MD + Mac Health a destra.',
      reel: 'Fensy Launchy + Canopy Shelf',
      icon: <FolderDown size={15} className="text-purple-300" />,
    },
    {
      key: 'notchEqWeatherTimer',
      title: '5. Dynamic Notch 6-Rooms Binaural + EQ 10-Bande + Timer Pill',
      desc: 'Equalizzatore cuffie, 6 stanze acustiche, sfondi meteo dinamici e Timer Click-to-Expand.',
      reel: 'Glance + Martin Rieger + Noci QR',
      icon: <Headphones size={15} className="text-cyan-300" />,
    },
    {
      key: 'widgetsV2',
      title: '6. Nuovi Widget Meteo Horizon+Forecast & Orologio 12-9-3-6 Chrono / Tourbillon',
      desc: 'Curva solare dorata Bari + 7 giorni unificati, quadrante Chrono Ultra e Tourbillon SVG 60fps.',
      reel: 'LaunchMeApp + BedroomApps',
      icon: <CloudSun size={15} className="text-amber-300" />,
    },
  ];

  return (
    <>
      {/* 1. Filtro SVG Globale per Rifrazione Ottica Liquid Glass (Louis Raillé / Ali 16KB) */}
      <svg width="0" height="0" className="pointer-events-none fixed">
        <defs>
          <filter id="jlauncherOpticalGlassV2" x="-8%" y="-8%" width="116%" height="116%">
            <feTurbulence type="fractalNoise" baseFrequency="0.012" numOctaves="2" result="noise" seed="27" />
            <feDisplacementMap in="SourceGraphic" in2="noise" scale="3.5" xChannelSelector="R" yChannelSelector="G" />
          </filter>
        </defs>
      </svg>

      {/* 2. Stili CSS puliti V2 (rimosso wildcard box-shadow nero a 2cm dal bordo #15) */}
      {enabled && features.opticalLiquidGlass && (
        <style>{`
          .v2-optical-active .lm-pill {
            border-color: rgba(255, 255, 255, 0.24) !important;
          }
        `}</style>
      )}

      {/* 3. Striscia LED Perimetrale Audio-Reattiva (#9, senza aloni rettangolari netti #15) */}
      {edgeLed.enabled && (isPlaying || enabled) && (() => {
        const baseAlpha = Math.max(0.06, Math.min(0.62, (edgeLed.intensity / 100) * ledEnergy * 0.65));
        const c1 =
          edgeLed.mode === 'ambilight' && mediaInfo?.artworkUrl
            ? palette.primary
            : edgeLed.mode === 'rainbow'
              ? `hsl(${Math.round(hueOffset)}, 90%, 60%)`
              : edgeLed.colorPrimary;
        const c2 =
          edgeLed.mode === 'ambilight' && mediaInfo?.artworkUrl
            ? palette.secondary
            : edgeLed.mode === 'rainbow'
              ? `hsl(${Math.round((hueOffset + 135) % 360)}, 90%, 60%)`
              : edgeLed.colorSecondary;

        return (
          <div
            aria-hidden="true"
            className="pointer-events-none fixed inset-0 z-[1] transition-opacity duration-300"
            style={{
              opacity: baseAlpha,
              background: `
                radial-gradient(ellipse 90% 12% at 50% 0%, ${c1} 0%, transparent 100%),
                radial-gradient(ellipse 90% 12% at 50% 100%, ${c2} 0%, transparent 100%),
                radial-gradient(ellipse 10% 85% at 0% 50%, ${c1} 0%, transparent 100%),
                radial-gradient(ellipse 10% 85% at 100% 50%, ${c2} 0%, transparent 100%)
              `,
              filter: 'blur(26px)',
            }}
          />
        );
      })()}

      {/* Particelle ambientali opzionali solo con V2 attiva */}
      {enabled && features.voxelVerseV2 && (
        <canvas
          ref={canvasRef}
          className="pointer-events-none fixed inset-0 z-[2] opacity-70"
        />
      )}

      {/* 4. Floating Approval & Switcher Bar in basso a destra quando V2 è attiva */}
      {enabled && !inspectorOpen && (
        <div className="fixed bottom-4 right-5 z-40 flex items-center gap-2 rounded-full border border-emerald-400/45 bg-neutral-950/90 px-3.5 py-1.5 text-xs text-white shadow-2xl backdrop-blur-2xl">
          <span className="flex items-center gap-1.5 font-bold text-emerald-300">
            <Sparkles size={13} className="animate-pulse" />
            <span>Versione 2.0 Attiva</span>
          </span>
          <button
            type="button"
            onClick={() => setInspectorOpen(true)}
            className="rounded-full bg-white/12 px-2.5 py-0.5 text-[11px] font-semibold text-white hover:bg-white/20 cursor-pointer"
          >
            Configura & Approva
          </button>
          <button
            type="button"
            onClick={approveV2}
            title="Approva e mantieni la Versione 2.0"
            className="flex items-center gap-1 rounded-full bg-emerald-500/25 border border-emerald-400/50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-200 hover:bg-emerald-500/40 cursor-pointer"
          >
            <ThumbsUp size={11} />
            <span>Approvo</span>
          </button>
          <button
            type="button"
            onClick={rejectV2}
            title="Disattiva V2 e torna subito alla Versione 1.0 Originale"
            className="flex items-center gap-1 rounded-full bg-rose-500/25 border border-rose-400/50 px-2.5 py-0.5 text-[11px] font-bold text-rose-200 hover:bg-rose-500/40 cursor-pointer"
          >
            <ThumbsDown size={11} />
            <span>Torna a V1</span>
          </button>
        </div>
      )}

      {/* 5. Modale / Drawer Completo di Confronto, Test & Approvazione V2.0 */}
      <AnimatePresence>
        {inspectorOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setInspectorOpen(false)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-6 backdrop-blur-xl select-none"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              onClick={(e) => e.stopPropagation()}
              className="relative flex max-h-[88vh] w-full max-w-[920px] flex-col overflow-hidden rounded-[32px] border border-white/22 bg-neutral-950/92 text-white shadow-[0_32px_90px_rgba(0,0,0,0.85)] backdrop-blur-3xl"
            >
              {/* Header */}
              <div className="flex items-center justify-between border-b border-white/12 px-6 py-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-emerald-500/20 border border-emerald-400/40 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-emerald-300">
                      ASUS Night Lab × Mac M4
                    </span>
                    <span className="text-[11px] text-white/55">
                      Stato: {approvalStatus === 'approved' ? '✅ Approvata' : approvalStatus === 'rejected' ? '↩️ Scartata (V1)' : '🧪 In Prova'}
                    </span>
                  </div>
                  <h2 className="mt-1 text-xl font-extrabold tracking-tight text-white">
                    JLauncherOS Versione 2.0 — Controllo Novità & Approvazione
                  </h2>
                  <p className="text-xs text-white/60">
                    Attiva o disattiva la V2 con un clic, scegli le animazioni 3D e decidi cosa tenere sul tuo Mac.
                  </p>
                </div>

                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setEnabled(!enabled)}
                    className={`flex items-center gap-2 rounded-full px-4 py-2 text-xs font-extrabold transition cursor-pointer ${
                      enabled
                        ? 'bg-emerald-400 text-neutral-950 shadow-[0_0_25px_rgba(52,211,153,0.5)]'
                        : 'bg-white/12 text-white hover:bg-white/20 border border-white/20'
                    }`}
                  >
                    <Sparkles size={14} />
                    <span>{enabled ? 'V2.0 ATTIVA SUL MAC' : 'ATTIVA V2.0 ORA'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setInspectorOpen(false)}
                    className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-white/70 hover:bg-white/20 hover:text-white cursor-pointer"
                  >
                    <X size={16} />
                  </button>
                </div>
              </div>

              {/* Body Scrollable */}
              <div className="flex-1 space-y-5 overflow-y-auto p-6">
                {/* Selettore Rapido 8 Transizioni 3D Cambio Pagina */}
                <div className="rounded-2xl border border-white/14 bg-white/[0.04] p-4">
                  <div className="mb-2.5 flex items-center justify-between">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-sky-300">
                      🧊 Scegli l&apos;Animazione 3D Cambio Pagina della Griglia (Frecce ← → o Swipe Trackpad)
                    </span>
                    <span className="text-[11px] text-white/55">Stile attivo: {transition3DStyle.toUpperCase()}</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {TRANSITION_3D_LIST.map((t) => {
                      const active = transition3DStyle === t.id;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => {
                            setEnabled(true);
                            setTransition3DStyle(t.id);
                          }}
                          className={`flex flex-col items-start rounded-xl border p-2.5 text-left transition cursor-pointer ${
                            active
                              ? 'border-sky-400 bg-sky-500/20 text-white shadow-md'
                              : 'border-white/10 bg-black/30 text-white/75 hover:bg-white/10'
                          }`}
                        >
                          <span className="text-xs font-bold">{t.label}</span>
                          <span className="mt-0.5 text-[10px] text-white/55 leading-snug">{t.desc}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Selettore Rapido 6 Stanze Binaurali + Preset Equalizzatore Cuffie */}
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div className="rounded-2xl border border-white/14 bg-white/[0.04] p-4">
                    <div className="mb-2 text-xs font-extrabold uppercase tracking-wider text-cyan-300">
                      🎧 Stanza Acustica Binaurale (Reel Martin Rieger 6-Rooms)
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {BINAURAL_ROOMS.map((r) => (
                        <button
                          key={r.id}
                          type="button"
                          onClick={() => {
                            setEnabled(true);
                            setBinauralRoom(r.id);
                          }}
                          className={`rounded-xl border px-2.5 py-1.5 text-[11px] font-bold transition cursor-pointer ${
                            binauralRoom === r.id
                              ? 'border-cyan-400 bg-cyan-500/25 text-white'
                              : 'border-white/10 bg-black/30 text-white/70 hover:bg-white/10'
                          }`}
                        >
                          {r.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-2xl border border-white/14 bg-white/[0.04] p-4">
                    <div className="mb-2 text-xs font-extrabold uppercase tracking-wider text-amber-300">
                      🎚️ Equalizzatore 10-Bande Cuffie / AirPods (Dynamic Notch)
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {EQ_PRESETS.map((p) => (
                        <button
                          key={p}
                          type="button"
                          onClick={() => {
                            setEnabled(true);
                            setHeadphoneEqPreset(p);
                          }}
                          className={`rounded-xl border px-3 py-1.5 text-[11px] font-bold transition cursor-pointer ${
                            headphoneEqPreset === p
                              ? 'border-amber-400 bg-amber-500/25 text-white'
                              : 'border-white/10 bg-black/30 text-white/70 hover:bg-white/10'
                          }`}
                        >
                          {p}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Striscia LED Perimetrale a Ritmo di Musica (#9) */}
                <div className="rounded-2xl border border-white/14 bg-white/[0.04] p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-sky-300">
                      <Zap size={13} />
                      <span>Striscia LED Perimetrale a Ritmo Musica</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setEdgeLed({ enabled: !edgeLed.enabled })}
                      className={`rounded-full px-3 py-1 text-[11px] font-bold cursor-pointer ${
                        edgeLed.enabled ? 'bg-emerald-400 text-black' : 'bg-white/10 text-white/70'
                      }`}
                    >
                      {edgeLed.enabled ? 'LED Attivo' : 'LED Spento'}
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {EDGE_LED_MODES.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setEdgeLed({ enabled: true, mode: m.id })}
                        className={`rounded-xl border px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                          edgeLed.mode === m.id
                            ? 'border-sky-400 bg-sky-500/25 text-white'
                            : 'border-white/10 bg-black/30 text-white/70 hover:bg-white/10'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 items-center text-[11px]">
                    <label className="flex items-center gap-2 text-white/80">
                      <span>Colore 1</span>
                      <input
                        type="color"
                        value={edgeLed.colorPrimary}
                        onChange={(e) => setEdgeLed({ colorPrimary: e.target.value })}
                        className="h-6 w-8 rounded bg-transparent cursor-pointer"
                      />
                    </label>
                    <label className="flex items-center gap-2 text-white/80">
                      <span>Colore 2</span>
                      <input
                        type="color"
                        value={edgeLed.colorSecondary}
                        onChange={(e) => setEdgeLed({ colorSecondary: e.target.value })}
                        className="h-6 w-8 rounded bg-transparent cursor-pointer"
                      />
                    </label>
                    <label className="flex flex-col gap-1 text-white/80">
                      <span>Intensità: {edgeLed.intensity}%</span>
                      <input
                        type="range"
                        min={10}
                        max={100}
                        value={edgeLed.intensity}
                        onChange={(e) => setEdgeLed({ intensity: Number(e.target.value) })}
                        className="h-1 accent-sky-400 cursor-pointer"
                      />
                    </label>
                    <label className="flex flex-col gap-1 text-white/80">
                      <span>Ritmo: {edgeLed.reactivity}%</span>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={edgeLed.reactivity}
                        onChange={(e) => setEdgeLed({ reactivity: Number(e.target.value) })}
                        className="h-1 accent-emerald-400 cursor-pointer"
                      />
                    </label>
                  </div>
                </div>

                {/* Lista dei 6 Moduli V2 attivabili/disattivabili singolarmente */}
                <div className="space-y-2">
                  <div className="text-xs font-extrabold uppercase tracking-wider text-emerald-300">
                    ⚙️ Attiva o Disattiva Singolarmente i 6 Moduli della Versione 2.0
                  </div>
                  <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
                    {featureItems.map((f) => {
                      const isOn = features[f.key];
                      return (
                        <div
                          key={f.key}
                          onClick={() => toggleFeature(f.key)}
                          className={`flex items-start justify-between gap-3 rounded-2xl border p-3.5 transition cursor-pointer ${
                            isOn
                              ? 'border-emerald-400/40 bg-emerald-500/10'
                              : 'border-white/10 bg-white/[0.03] opacity-65'
                          }`}
                        >
                          <div className="flex items-start gap-2.5">
                            <div className="mt-0.5 rounded-xl bg-white/10 p-2">{f.icon}</div>
                            <div>
                              <div className="text-xs font-bold text-white">{f.title}</div>
                              <div className="mt-0.5 text-[11px] text-white/65 leading-snug">{f.desc}</div>
                              <div className="mt-1 text-[10px] font-semibold text-sky-300/90">
                                🎥 Reel: {f.reel}
                              </div>
                            </div>
                          </div>
                          <span
                            className={`mt-1 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                              isOn
                                ? 'border-emerald-400 bg-emerald-400 text-black'
                                : 'border-white/30 bg-transparent'
                            }`}
                          >
                            {isOn && <Check size={12} strokeWidth={3} />}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Footer Approvazione */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/12 bg-black/40 px-6 py-4">
                <a
                  href="http://192.168.31.239:8765/lab"
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center gap-1.5 rounded-xl border border-sky-400/40 bg-sky-500/15 px-3.5 py-2 text-xs font-bold text-sky-200 hover:bg-sky-500/25"
                >
                  <ExternalLink size={13} />
                  <span>Apri Galleria 100 Task & Tavole 60 FPS sull&apos;ASUS (/lab)</span>
                </a>

                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={rejectV2}
                    className="flex items-center gap-1.5 rounded-xl border border-rose-400/45 bg-rose-500/20 px-4 py-2 text-xs font-extrabold text-rose-200 hover:bg-rose-500/35 cursor-pointer"
                  >
                    <ThumbsDown size={14} />
                    <span>Non Mi Piace (Torna a V1 Originale)</span>
                  </button>
                  <button
                    type="button"
                    onClick={approveV2}
                    className="flex items-center gap-1.5 rounded-xl border border-emerald-400 bg-emerald-400 px-5 py-2 text-xs font-extrabold text-neutral-950 shadow-[0_0_25px_rgba(52,211,153,0.45)] hover:bg-emerald-300 cursor-pointer"
                  >
                    <ThumbsUp size={14} />
                    <span>Approva Versione 2.0 sul Mac!</span>
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
};

export default NightLabV2Controller;
