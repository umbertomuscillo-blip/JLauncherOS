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
import { useIPCBridge } from '@/context/IPCBridgeContext';
import { onJarvisInvoke, type JarvisInvokeSource } from '@/services/jarvisBridge';
import { speakJarvis, stopJarvisSpeech } from '@/services/jarvisVoiceEngine';
import { SubagentAvatars, type SubagentRole, type SubagentStatus } from './SubagentAvatars';
import { PixelPet } from './PixelPet';
import { PocketShelf } from './PocketShelf';
import { PrecisionTimer } from './PrecisionTimer';
import { ColorSamplingHub } from './ColorSamplingHub';
import type { MediaTrackInfo, NotchMetrics } from '~types';

export type NotchVisualState = 'jarvis' | 'alert' | 'media-expanded' | 'media' | 'idle';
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
  const barHeight =
    notchMetrics.menuBarHeight && notchMetrics.menuBarHeight > 0
      ? notchMetrics.menuBarHeight
      : notchMetrics.notchHeight;
  switch (visualState) {
    case 'jarvis':
      // Canvas HUD (1.1.E): il Notch si espande verso il basso per ospitare la risposta di JARVIS.
      return {
        width: 500,
        height: 160 + (hasNotch ? barHeight * 0.5 : 0),
        borderRadius: 28,
      };
    case 'alert':
      return {
        width: Math.max(notchMetrics.notchWidth + 150, 360),
        height: Math.max(barHeight, 40),
        borderRadius: 24,
      };
    case 'media-expanded': {
      const notchPad = hasNotch ? barHeight : 0;
      if (activeTab === 'shelf') {
        return {
          width: 500,
          height: 142 + notchPad,
          borderRadius: 28,
        };
      }
      if (activeTab === 'timer') {
        return {
          width: 480,
          height: 142 + notchPad,
          borderRadius: 28,
        };
      }
      if (activeTab === 'colors') {
        return {
          width: 460,
          height: 132 + notchPad,
          borderRadius: 28,
        };
      }
      return {
        width: 440,
        height: 132 + notchPad,
        borderRadius: 28,
      };
    }
    case 'media':
      return {
        width: hasNotch ? Math.max(notchMetrics.notchWidth + 240, 420) : 380,
        height: Math.max(barHeight, 40),
        borderRadius: 24,
      };
    case 'idle':
    default:
      return {
        width: hasNotch ? notchMetrics.notchWidth : 180,
        height: hasNotch ? notchMetrics.notchHeight : Math.max(barHeight, 28),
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

interface JarvisCard {
  prompt: string;
  answer: string;
  status: 'thinking' | 'done' | 'error';
  source: JarvisInvokeSource;
}

interface TicketResultPayload {
  task_id?: string;
  assigned_to?: string;
  result?: Record<string, unknown> | null;
  error?: string | null;
}

function summarizeTicket(t: TicketResultPayload): string {
  const r = t.result ?? {};
  const status = typeof r.status === 'string' ? r.status : 'completed';
  const msg = typeof r.message === 'string' ? ` — ${r.message}` : '';
  return `${t.assigned_to ?? 'JARVIS'}: ${status}${msg}`;
}

export const DynamicNotchOverlay: React.FC = () => {
  const { notchMetrics: rawNotchMetrics, lastNotice } = useLauncherState();
  const isBrowserSim =
    typeof window !== 'undefined' && !('__TAURI_INTERNALS__' in window);
  const simParams = isBrowserSim ? new URLSearchParams(window.location.search) : null;
  const isSimNotch = simParams?.get('simNotch') === '1';
  const isSimMedia = simParams?.get('simMedia') === '1';

  const notchMetrics: NotchMetrics = isSimNotch
    ? {
        hasNotch: true,
        topInset: 37.5,
        menuBarHeight: 37.5,
        notchX: 652,
        notchWidth: 208,
        notchHeight: 37.5,
        screenWidth: 1512,
        screenHeight: 982,
      }
    : rawNotchMetrics;

  const { isAnimationPaused } = useVisibilityPause();
  const { call, subscribe, isAuthenticated } = useIPCBridge();

  const [jarvisCard, setJarvisCard] = useState<JarvisCard | null>(null);
  const [showTranscript, setShowTranscript] = useState(true);
  const [transcript, setTranscript] = useState('');
  const [agentStatuses, setAgentStatuses] = useState<Partial<Record<SubagentRole, SubagentStatus>>>({});

  const [mediaInfo, setMediaInfo] = useState<MediaTrackInfo | null>(
    isSimMedia
      ? {
          state: 'playing',
          title: 'How Deep Is Your Love',
          artist: 'Calvin Harris & Disciples',
          album: 'Motion',
          player: 'spotify',
          durationSecs: 212,
          positionSecs: 64,
        }
      : null,
  );
  const [activeAlert, setActiveAlert] = useState<string | null>(null);
  const [isMediaExpanded, setIsMediaExpanded] = useState(false);
  const [activeTab, setActiveTab] = useState<NotchTab>('media');

  const alertTimerRef = useRef<number | null>(null);
  const hoverCloseTimerRef = useRef<number | null>(null);
  const openedByHoverRef = useRef<boolean>(false);

  const closeJarvis = useCallback((source: 'keyboard' | 'vad_mic' = 'keyboard') => {
    stopJarvisSpeech(source);
    if (isAuthenticated) {
      call('voice.bargeIn', { source }).catch((err) =>
        console.error('[DynamicNotch] voice.bargeIn fallito:', err),
      );
    }
    setJarvisCard(null);
    setTranscript('');
  }, [call, isAuthenticated]);

  // Invocazione JARVIS (⇧J dal Launcher o voce): dispatch + esecuzione ticket sul subagente
  useEffect(() => {
    let unlisten: (() => void) | undefined;
    let cancelled = false;
    onJarvisInvoke((p) => {
      setJarvisCard({ prompt: p.prompt, answer: '', status: 'thinking', source: p.source });
      void (async () => {
        try {
          const dispatched = await call<TicketResultPayload>('agent.dispatchTask', { prompt: p.prompt });
          const executed = await call<TicketResultPayload>('agent.executeTicket', {
            task_id: dispatched.result.task_id,
          });
          const text = executed.result.error ? `Errore: ${executed.result.error}` : summarizeTicket(executed.result);
          setJarvisCard((prev) => (prev ? { ...prev, answer: text, status: 'done' } : prev));
          if (p.source === 'voice') {
            void speakJarvis(text);
          }
        } catch (err) {
          console.error('[DynamicNotch] invocazione JARVIS fallita:', err);
          setJarvisCard((prev) =>
            prev ? { ...prev, answer: 'JARVIS non raggiungibile (daemon :8765).', status: 'error' } : prev,
          );
        }
      })();
    })
      .then((fn) => {
        if (cancelled) fn();
        else unlisten = fn;
      })
      .catch((err) => console.error('[DynamicNotch] onJarvisInvoke fallito:', err));
    return () => {
      cancelled = true;
      unlisten?.();
    };
  }, [call]);

  // Eventi push: stato subagenti (avatar) e trascrizione vocale live
  useEffect(() => {
    const setStatus = (t: TicketResultPayload, status: SubagentStatus) => {
      if (!t.assigned_to) return;
      setAgentStatuses((prev) => ({ ...prev, [t.assigned_to as SubagentRole]: status }));
    };
    const offRun = subscribe('event.agent.ticketRunning', (t: TicketResultPayload) => setStatus(t, 'working'));
    const offDone = subscribe('event.agent.ticketCompleted', (t: TicketResultPayload) =>
      setStatus(t, t.error ? 'error' : 'idle'),
    );
    const offTr = subscribe('event.voice.transcript', (p: { text?: string }) => setTranscript(p.text ?? ''));
    const offBarge = subscribe('event.voice.bargeIn', () => stopJarvisSpeech('vad_mic'));
    return () => {
      offRun();
      offDone();
      offTr();
      offBarge();
    };
  }, [subscribe]);

  // Gestione tastiera: Esc/Spazio = barge-in su JARVIS; Esc chiude espansione
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (jarvisCard && (e.key === 'Escape' || e.code === 'Space')) {
        e.preventDefault();
        closeJarvis('keyboard');
        return;
      }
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
  }, [isMediaExpanded, activeAlert, jarvisCard, closeJarvis]);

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

  // 2. Polling Media nativo: attivo SOLO se le animazioni non sono in pausa (0% CPU) e non siamo in simMedia
  useEffect(() => {
    if (isAnimationPaused || isSimMedia) return;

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
  }, [isAnimationPaused, isSimMedia]);

  // Sincronizzazione espansione finestra Cocoa nativa
  useEffect(() => {
    void setNotchExpanded(isMediaExpanded || jarvisCard !== null);
  }, [isMediaExpanded, jarvisCard]);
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
  type NotchVisualState = 'jarvis' | 'alert' | 'media-expanded' | 'media' | 'idle';
  let visualState: NotchVisualState = 'idle';

  if (jarvisCard) {
    visualState = 'jarvis';
  } else if (activeAlert) {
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
      onMouseEnter={() => {
        if (hoverCloseTimerRef.current !== null) {
          window.clearTimeout(hoverCloseTimerRef.current);
          hoverCloseTimerRef.current = null;
        }
        if (!isMediaExpanded && !jarvisCard) {
          openedByHoverRef.current = true;
          setIsMediaExpanded(true);
        }
      }}
      onMouseLeave={() => {
        if (openedByHoverRef.current && isMediaExpanded && !jarvisCard) {
          hoverCloseTimerRef.current = window.setTimeout(() => {
            openedByHoverRef.current = false;
            setIsMediaExpanded(false);
            hoverCloseTimerRef.current = null;
          }, 220);
        }
      }}
      onDragEnter={(e) => {
        e.preventDefault();
        openedByHoverRef.current = false;
        setActiveTab('shelf');
        setIsMediaExpanded(true);
      }}
      onDragOver={(e) => e.preventDefault()}
      className={`fixed top-0 left-1/2 -translate-x-1/2 z-50 flex items-start justify-center px-6 pb-2 pointer-events-auto select-none ${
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
          overflow: 'visible',
        }}
        transition={springTransition}
        onClick={() => {
          openedByHoverRef.current = false;
          if (visualState === 'idle' || visualState === 'media') {
            setIsMediaExpanded(true);
          } else if (visualState === 'media-expanded') {
            setIsMediaExpanded(false);
          }
        }}
        className={`relative transition-colors duration-200 cursor-pointer ${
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
        {/* Raccordi concavi (ear curves) per fondere il Notch con il bordo superiore dello schermo */}
        {hasNotch && (
          <>
            <svg
              aria-hidden="true"
              width="14"
              height="14"
              viewBox="0 0 14 14"
              className="pointer-events-none absolute -left-[14px] top-0"
            >
              <path d="M 0 0 L 14 0 L 14 14 Q 14 0 0 0 Z" fill="#000000" />
            </svg>
            <svg
              aria-hidden="true"
              width="14"
              height="14"
              viewBox="0 0 14 14"
              className="pointer-events-none absolute -right-[14px] top-0"
            >
              <path d="M 0 0 L 14 0 Q 0 0 0 14 Z" fill="#000000" />
            </svg>
          </>
        )}

        <div className="relative flex items-center justify-between w-full h-full overflow-hidden rounded-[inherit]">
        <AnimatePresence>
          {/* STATO 0: JARVIS CANVAS HUD (risposta espandibile verso il basso) */}
          {visualState === 'jarvis' && jarvisCard && (
            <motion.div
              key="jarvis"
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.22 }}
              style={{
                paddingTop: hasNotch ? `${Math.max(notchMetrics.notchHeight - 2, 30)}px` : '12px',
              }}
              className="flex flex-col w-full h-full px-4 pb-3 gap-2 text-white"
            >
              <div className="flex items-center justify-between gap-2">
                <SubagentAvatars statuses={agentStatuses} paused={isAnimationPaused} />
                <div className="flex items-center gap-2">
                  {jarvisCard.source === 'voice' && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setShowTranscript((v) => !v);
                      }}
                      className="text-[10px] px-2 py-0.5 rounded-full border border-white/20 text-white/70 hover:text-white cursor-pointer"
                    >
                      Trascrizione {showTranscript ? 'ON' : 'OFF'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      closeJarvis('keyboard');
                    }}
                    title="Interrompi (Esc / Spazio)"
                    className="p-1 rounded-full text-white/50 hover:text-white cursor-pointer"
                  >
                    <X size={13} />
                  </button>
                </div>
              </div>
              <div className="text-[11px] text-white/50 truncate">› {jarvisCard.prompt}</div>
              <div className="flex-1 overflow-y-auto text-xs leading-snug text-white/95">
                {jarvisCard.status === 'thinking' ? (
                  <span className="text-white/60">JARVIS sta elaborando…</span>
                ) : (
                  jarvisCard.answer
                )}
              </div>
              {jarvisCard.source === 'voice' && showTranscript && transcript && (
                <div className="text-[10px] italic text-white/60 truncate">“{transcript}”</div>
              )}
            </motion.div>
          )}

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
              className="flex items-center justify-between w-full h-full px-3 gap-2"
            >
              {/* Ala Sinistra: Copertina + Titolo (evita sempre la zona centrale del Notch fisico) */}
              <div className="flex items-center gap-2 min-w-0 flex-1">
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
                  <span className="text-[11px] font-semibold text-white/95 truncate">
                    {mediaInfo.title}
                  </span>
                  {!hasNotch && (
                    <span className="text-[10px] text-white/60 truncate">
                      {mediaInfo.artist || 'In riproduzione'}
                    </span>
                  )}
                </div>
              </div>

              {/* Zona centrale riservata al Notch fisico della webcam */}
              {hasNotch && (
                <div
                  aria-hidden="true"
                  style={{ width: notchMetrics.notchWidth }}
                  className="shrink-0 h-full"
                />
              )}

              {/* Ala Destra: Artista compatto (se hasNotch) + Equalizzatore animato */}
              <div className="flex items-center justify-end gap-2 min-w-0 flex-1">
                {hasNotch && mediaInfo.artist && (
                  <span className="text-[10px] text-white/65 truncate max-w-[74px] text-right">
                    {mediaInfo.artist}
                  </span>
                )}
                <div className="flex items-end gap-1 h-3.5 shrink-0 px-0.5" aria-hidden="true">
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
              style={{
                paddingTop: hasNotch ? `${Math.max(notchMetrics.notchHeight - 4, 28)}px` : '8px',
              }}
              className="flex flex-col justify-between w-full h-full px-3.5 pb-3 gap-1"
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
        </div>
      </motion.div>
    </div>
  );
};

export default DynamicNotchOverlay;
