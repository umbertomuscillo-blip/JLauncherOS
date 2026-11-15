import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  CheckCircle2,
  Clock,
  FolderDown,
  Info,
  Layers,
  Music,
  Pause,
  Pipette,
  Play,
  SkipBack,
  SkipForward,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import { useLauncherState } from '@/context/LauncherStateContext';
import { useVisibilityPause } from '@/context/VisibilityPauseContext';
import {
  getMediaStatus,
  mediaNextTrack,
  mediaPlayPause,
  mediaPreviousTrack,
  setNotchExpanded,
} from '@/services/tauriBridge';
import { PixelPet } from './PixelPet';
import { PocketShelf } from './PocketShelf';
import { PrecisionTimer } from './PrecisionTimer';
import { ColorSamplingHub } from './ColorSamplingHub';
import type { MediaTrackInfo, NotchMetrics } from '~types';

export type NotchVisualState = 'alert' | 'media-expanded' | 'media' | 'idle';
export type NotchTab = 'media' | 'shelf' | 'timer' | 'colors';

/**
 * Calcola le dimensioni e il raggio di curvatura del Notch in base allo stato interattivo
 * e alle caratteristiche fisiche dello schermo rilevate da Cocoa.
 */
export function computeNotchDimensions(
  visualState: NotchVisualState,
  notchMetrics: NotchMetrics,
  activeTab: NotchTab = 'media',
) {
  const hasNotch = notchMetrics.hasNotch;
  switch (visualState) {
    case 'alert':
      return {
        width: 360,
        height: Math.max(notchMetrics.notchHeight, 44),
        borderRadius: 24,
      };
    case 'media-expanded':
      if (activeTab === 'shelf') {
        return {
          width: 500,
          height: 120,
          borderRadius: 28,
        };
      }
      if (activeTab === 'timer') {
        return {
          width: 480,
          height: 120,
          borderRadius: 28,
        };
      }
      if (activeTab === 'colors') {
        return {
          width: 460,
          height: 110,
          borderRadius: 28,
        };
      }
      return {
        width: 440,
        height: 104,
        borderRadius: 28,
      };
    case 'media':
      return {
        width: 390,
        height: Math.max(notchMetrics.notchHeight, 48),
        borderRadius: 24,
      };
    case 'idle':
    default:
      return {
        width: hasNotch ? notchMetrics.notchWidth : 180,
        height: hasNotch ? notchMetrics.notchHeight : 32,
        borderRadius: hasNotch ? 16 : 24,
      };
  }
}

/**
 * Determina se un punto (cursore mouse) si trova all'interno della zona cieca del Notch.
 */
export function isPointerInNotchZone(
  pointerX: number,
  pointerY: number,
  screenWidth: number,
  metrics: NotchMetrics,
): boolean {
  const screenCenterX = screenWidth / 2;
  const notchHalfWidth = (metrics.hasNotch ? metrics.notchWidth : 180) / 2 + 16;
  const notchMaxY = metrics.hasNotch ? metrics.notchHeight + 24 : 48;
  return pointerY <= notchMaxY && Math.abs(pointerX - screenCenterX) <= notchHalfWidth;
}

export const DynamicNotchOverlay: React.FC = () => {
  const { notchMetrics, lastNotice } = useLauncherState();
  const { isAnimationPaused } = useVisibilityPause();

  const [mediaInfo, setMediaInfo] = useState<MediaTrackInfo | null>(null);
  const [activeAlert, setActiveAlert] = useState<string | null>(null);
  const [isMediaExpanded, setIsMediaExpanded] = useState(false);
  const [activeTab, setActiveTab] = useState<NotchTab>('media');

  const alertTimerRef = useRef<number | null>(null);

  // Gestione tastiera: chiudi espansione su Escape
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isMediaExpanded) {
          e.preventDefault();
          setIsMediaExpanded(false);
        } else if (activeAlert) {
          e.preventDefault();
          setActiveAlert(null);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isMediaExpanded, activeAlert]);

  // 1. Gestione Action Alert da lastNotice (auto-dismiss dopo 3.5s)
  useEffect(() => {
    if (lastNotice) {
      setActiveAlert(lastNotice);
      if (alertTimerRef.current !== null) {
        window.clearTimeout(alertTimerRef.current);
      }
      alertTimerRef.current = window.setTimeout(() => {
        setActiveAlert(null);
        alertTimerRef.current = null;
      }, 3500);
    }
  }, [lastNotice]);

  // 2. Polling Media nativo: attivo SOLO se le animazioni non sono in pausa (0% CPU)
  useEffect(() => {
    if (isAnimationPaused) return;

    let isMounted = true;
    const fetchMedia = async () => {
      try {
        const status = await getMediaStatus();
        if (isMounted) {
          setMediaInfo(status);
        }
      } catch (err) {
        console.warn('[DynamicNotch] Lettura media fallita:', err);
      }
    };

    void fetchMedia();
    const interval = window.setInterval(fetchMedia, 2000);

    return () => {
      isMounted = false;
      window.clearInterval(interval);
    };
  }, [isAnimationPaused]);

  // Sincronizzazione espansione finestra Cocoa nativa
  useEffect(() => {
    void setNotchExpanded(isMediaExpanded);
  }, [isMediaExpanded]);
  const handleTogglePlay = useCallback(async (e: React.MouseEvent) => {
    e.stopPropagation();
    await mediaPlayPause();
    const updated = await getMediaStatus();
    setMediaInfo(updated);
  }, []);

  const handleNext = useCallback(async (e: React.MouseEvent) => {
    e.stopPropagation();
    await mediaNextTrack();
    const updated = await getMediaStatus();
    setMediaInfo(updated);
  }, []);

  const handlePrev = useCallback(async (e: React.MouseEvent) => {
    e.stopPropagation();
    await mediaPreviousTrack();
    const updated = await getMediaStatus();
    setMediaInfo(updated);
  }, []);

  const hasNotch = notchMetrics.hasNotch;
  const isPlaying = mediaInfo?.state === 'playing';
  const hasTrack = Boolean(mediaInfo?.title);

  // Selezione icona per gli alert
  const getAlertIcon = (text: string) => {
    const lower = text.toLowerCase();
    if (lower.includes('disinstallat') || lower.includes('cestin')) {
      return <Trash2 size={15} className="text-red-400 shrink-0" />;
    }
    if (lower.includes('spazio') || lower.includes('space')) {
      return <Layers size={15} className="text-purple-400 shrink-0" />;
    }
    if (lower.includes('workflow')) {
      return <Zap size={15} className="text-amber-400 shrink-0" />;
    }
    if (lower.includes('salvat') || lower.includes('applicat') || lower.includes('copiat')) {
      return <CheckCircle2 size={15} className="text-emerald-400 shrink-0" />;
    }
    return <Info size={15} className="text-blue-400 shrink-0" />;
  };

  // Determinazione stato visivo corrente
  type NotchVisualState = 'alert' | 'media-expanded' | 'media' | 'idle';
  let visualState: NotchVisualState = 'idle';

  if (activeAlert) {
    visualState = 'alert';
  } else if (isMediaExpanded) {
    visualState = 'media-expanded';
  } else if (isPlaying && hasTrack) {
    visualState = 'media';
  } else {
    visualState = 'idle';
  }

  const dim = computeNotchDimensions(visualState, notchMetrics, activeTab);

  // Fisica a molla: stessa curva del resto della UI, con massa bassa perché
  // l'oggetto è piccolo e deve rispondere entro un frame.
  const springTransition = {
    type: 'spring' as const,
    stiffness: 420,
    damping: 34,
    mass: 0.9,
  };

  return (
    <div
      onDragEnter={(e) => {
        e.preventDefault();
        setActiveTab('shelf');
        setIsMediaExpanded(true);
      }}
      onDragOver={(e) => e.preventDefault()}
      className={`fixed top-0 left-1/2 -translate-x-1/2 z-50 flex items-start justify-center pointer-events-auto select-none ${
        !hasNotch ? 'pt-2' : ''
      }`}
    >
      <motion.div
        initial={false}
        animate={{
          width: dim.width,
          height: dim.height,
          // Con notch hardware i due angoli superiori devono restare squadrati:
          // la barra non è un oggetto appoggiato, è la continuazione del bezel.
          // Un raggio in alto apre due fessure chiare ai lati del notch fisico.
          borderTopLeftRadius: hasNotch ? 0 : dim.borderRadius,
          borderTopRightRadius: hasNotch ? 0 : dim.borderRadius,
          borderBottomLeftRadius: dim.borderRadius,
          borderBottomRightRadius: dim.borderRadius,
        }}
        style={{
          overflow: 'hidden',
        }}
        transition={springTransition}
        onClick={() => {
          if (visualState === 'media') {
            setIsMediaExpanded(true);
          } else if (visualState === 'media-expanded') {
            setIsMediaExpanded(false);
          }
        }}
        className={`relative flex items-center justify-between overflow-hidden transition-colors duration-200 cursor-pointer ${
          // Nessuna ombra sul notch hardware: un'ombra su un elemento fuso con
          // la cornice è la bugia che smaschera l'overlay.
          hasNotch ? 'bg-black text-white' : 'bg-black/90 text-white backdrop-blur-2xl border border-white/10 shadow-2xl shadow-black/80'
        }`}
        title={
          visualState === 'media'
            ? 'Fai clic per aprire i controlli multimediali'
            : visualState === 'media-expanded'
              ? 'Fai clic per comprimere'
              : undefined
        }
      >
        <AnimatePresence>
          {/* STATO 1: ACTION ALERT (DROP-DOWN BANNER) */}
          {visualState === 'alert' && activeAlert && (
            <motion.div
              key="alert"
              initial={{ opacity: 0, y: -8, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -6, scale: 0.95 }}
              transition={{ duration: 0.2 }}
              className="flex items-center gap-2.5 px-4 w-full h-full text-xs font-medium text-white/95"
            >
              <PixelPet compact={true} isAlert={true} className="shrink-0 -ml-1" />
              {getAlertIcon(activeAlert)}
              <span className="truncate flex-1 tracking-tight">{activeAlert}</span>
            </motion.div>
          )}

          {/* STATO 2: MEDIA COMPACT */}
          {visualState === 'media' && mediaInfo && (
            <motion.div
              key="media-compact"
              initial={{ opacity: 0, scale: 0.92 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.92 }}
              transition={{ duration: 0.2 }}
              className="flex items-center justify-between w-full h-full px-3.5 gap-3"
            >
              {/* Sinistra: Copertina / Icona + Titolo */}
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                {mediaInfo.artworkUrl ? (
                  <img
                    src={mediaInfo.artworkUrl}
                    alt={mediaInfo.title}
                    className="w-6 h-6 rounded-md object-cover border border-white/20 shrink-0 shadow-sm"
                  />
                ) : (
                  <div className="w-6 h-6 rounded-md bg-gradient-to-tr from-pink-500 to-purple-600 flex items-center justify-center shrink-0 shadow-sm">
                    <Music size={12} className="text-white" />
                  </div>
                )}
                <div className="flex flex-col min-w-0 leading-tight">
                  <span className="text-xs font-semibold text-white/95 truncate">
                    {mediaInfo.title}
                  </span>
                  <span className="text-[10px] text-white/60 truncate">
                    {mediaInfo.artist || 'In riproduzione'}
                  </span>
                </div>
              </div>

              {/* Destra: Equalizzatore Audio animato a 5 barre con gradiente dinamico (0% CPU se isAnimationPaused) */}
              <div className="flex items-end gap-1 h-3.5 shrink-0 px-1" aria-hidden="true">
                {[
                  { id: 'b1', h: [4, 14, 6, 12, 4], dur: 0.65 },
                  { id: 'b2', h: [8, 4, 14, 6, 8], dur: 0.55 },
                  { id: 'b3', h: [6, 14, 8, 4, 6], dur: 0.75 },
                  { id: 'b4', h: [12, 6, 4, 14, 12], dur: 0.6 },
                  { id: 'b5', h: [5, 12, 14, 8, 5], dur: 0.7 },
                ].map((bar) => (
                  <motion.span
                    key={bar.id}
                    animate={
                      isAnimationPaused
                        ? { height: 6 }
                        : { height: bar.h }
                    }
                    transition={
                      isAnimationPaused
                        ? { duration: 0 }
                        : {
                            repeat: Infinity,
                            duration: bar.dur,
                            ease: 'easeInOut',
                          }
                    }
                    style={{
                      background: 'linear-gradient(to top, #10b981, #06b6d4)',
                    }}
                    className="w-[2.5px] rounded-full shadow-[0_0_8px_rgba(16,185,129,0.5)]"
                  />
                ))}
              </div>
            </motion.div>
          )}

          {/* STATO 3: NOTCH EXPANDED (MULTI-TAB OPERATIVO: MEDIA, SHELF & AIRDROP, TIMER, COLORS) */}
          {visualState === 'media-expanded' && (
            <motion.div
              key="media-expanded"
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 4 }}
              transition={{ duration: 0.22 }}
              className="flex flex-col justify-between w-full h-full px-3 pt-1.5 pb-2 gap-1"
            >
              {/* Header Tab Bar di Navigazione Rapida */}
              <div className="flex items-center justify-between w-full px-1 border-b border-white/10 pb-1">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setActiveTab('media');
                    }}
                    className={`flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium transition-all ${
                      activeTab === 'media'
                        ? 'bg-white/20 text-white font-bold'
                        : 'text-white/50 hover:text-white'
                    }`}
                  >
                    <Music size={11} />
                    <span>Musica</span>
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setActiveTab('shelf');
                    }}
                    className={`flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium transition-all ${
                      activeTab === 'shelf'
                        ? 'bg-[#0a84ff]/30 text-[#0a84ff] font-bold border border-[#0a84ff]/40'
                        : 'text-white/50 hover:text-white'
                    }`}
                  >
                    <FolderDown size={11} />
                    <span>Shelf & AirDrop</span>
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setActiveTab('timer');
                    }}
                    className={`flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium transition-all ${
                      activeTab === 'timer'
                        ? 'bg-amber-500/30 text-amber-300 font-bold border border-amber-500/40'
                        : 'text-white/50 hover:text-white'
                    }`}
                  >
                    <Clock size={11} />
                    <span>Timer</span>
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setActiveTab('colors');
                    }}
                    className={`flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium transition-all ${
                      activeTab === 'colors'
                        ? 'bg-purple-500/30 text-purple-300 font-bold border border-purple-500/40'
                        : 'text-white/50 hover:text-white'
                    }`}
                  >
                    <Pipette size={11} />
                    <span>Colors</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setIsMediaExpanded(false);
                  }}
                  className="p-1 rounded-full text-white/50 hover:text-white hover:bg-white/10 transition-colors"
                  title="Comprimi Notch"
                >
                  <X size={12} />
                </button>
              </div>

              {/* Contenuto Tab */}
              {activeTab === 'shelf' ? (
                <div className="flex-1 w-full flex items-center">
                  <PocketShelf className="w-full h-full" />
                </div>
              ) : activeTab === 'timer' ? (
                <div className="flex-1 w-full flex items-center">
                  <PrecisionTimer className="w-full h-full" />
                </div>
              ) : activeTab === 'colors' ? (
                <div className="flex-1 w-full flex items-center">
                  <ColorSamplingHub className="w-full h-full" />
                </div>
              ) : (
                /* Tab Media Player Standard */
                <div className="flex flex-col justify-between flex-1 w-full gap-1 pt-1">
                  <div className="flex items-center justify-between w-full gap-3">
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      {mediaInfo?.artworkUrl ? (
                        <img
                          src={mediaInfo.artworkUrl}
                          alt={mediaInfo.title}
                          className="w-9 h-9 rounded-lg object-cover border border-white/20 shrink-0 shadow-md"
                        />
                      ) : (
                        <div className="w-9 h-9 rounded-lg bg-gradient-to-tr from-pink-500 to-purple-600 flex items-center justify-center shrink-0 shadow-md">
                          <Music size={16} className="text-white" />
                        </div>
                      )}
                      <div className="flex flex-col min-w-0">
                        <span className="text-xs font-bold text-white truncate leading-tight">
                          {mediaInfo?.title || 'Nessuna riproduzione'}
                        </span>
                        <span className="text-[11px] text-white/60 truncate leading-tight">
                          {mediaInfo?.artist || 'LaunchMe Audio Engine'}
                        </span>
                      </div>
                    </div>

                    {/* Mascot PixelPet compatto & Badge Player */}
                    <div className="flex items-center gap-1.5 shrink-0">
                      <PixelPet
                        compact={true}
                        isPlayingMusic={isPlaying}
                        trackTitle={mediaInfo?.title}
                      />
                      <span className="text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 rounded-full bg-white/10 text-white/70 border border-white/15">
                        {mediaInfo?.player || 'idle'}
                      </span>
                    </div>
                  </div>

                  {/* Riga Controlli Play / Next / Prev */}
                  <div className="flex items-center justify-center gap-6 w-full pb-0.5">
                    <button
                      type="button"
                      onClick={handlePrev}
                      className="p-1 rounded-full text-white/70 hover:text-white hover:bg-white/10 transition-colors"
                      title="Traccia precedente"
                    >
                      <SkipBack size={15} />
                    </button>
                    <button
                      type="button"
                      onClick={handleTogglePlay}
                      className="w-7 h-7 rounded-full bg-white text-black flex items-center justify-center hover:scale-105 active:scale-95 transition-all shadow-md shrink-0 cursor-pointer"
                      title={isPlaying ? 'Pausa' : 'Riproduci'}
                    >
                      {isPlaying ? <Pause size={14} fill="black" /> : <Play size={14} fill="black" className="ml-0.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={handleNext}
                      className="p-1 rounded-full text-white/70 hover:text-white hover:bg-white/10 transition-colors"
                      title="Traccia successiva"
                    >
                      <SkipForward size={15} />
                    </button>
                  </div>
                </div>
              )}
            </motion.div>
          )}

          {/* STATO 4: IDLE */}
          {visualState === 'idle' && (
            <motion.div
              key="idle"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="flex items-center justify-center w-full h-full text-white/40"
            >
              {!hasNotch && (
                <div className="flex items-center gap-2 px-3">
                  <div className="w-1.5 h-1.5 rounded-full bg-emerald-400/80 shadow-[0_0_6px_rgba(52,211,153,0.4)]" />
                  <span className="text-[11px] font-medium tracking-wider text-white/70">
                    LaunchMe
                  </span>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </div>
  );
};

export default DynamicNotchOverlay;
