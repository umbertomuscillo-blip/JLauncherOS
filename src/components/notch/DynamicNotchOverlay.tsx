import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { resolveAppleSpring, SPRING_NOTCH } from '@/lib/appleSprings';
import {
  Activity,
  CheckCircle2,
  Clock,
  FolderDown,
  Info,
  Layers,
  LayoutGrid,
  Lightbulb,
  Music,
  Pause,
  Pipette,
  Play,
  RotateCcw,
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
  launchApp,
  mediaNextTrack,
  mediaPlayPause,
  mediaPreviousTrack,
  setNotchExpanded,
} from '@/services/tauriBridge';
import { MacAppSquircleIcon } from '@/components/icons/LaunchMeIcons';
import { MOCK_APPS } from '@/dev/mockApps';
import {
  formatShortMonth,
  formatShortWeekday,
  getMessages,
  type LaunchMeLang,
} from '@/i18n/launchmeLocale';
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
export type NotchTab = 'bento' | 'media' | 'shelf' | 'timer' | 'colors';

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
      if (activeTab === 'bento') {
        return {
          width: 720,
          height: 172 + notchPad,
          borderRadius: 28,
        };
      }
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
  const { notchMetrics: rawNotchMetrics, lastNotice, apps, theme } = useLauncherState();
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
  const prefersReduced = useReducedMotion();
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
  const [activeTab, setActiveTab] = useState<NotchTab>('bento');
  const [bentoTimerSecs, setBentoTimerSecs] = useState<number>(19 * 60 + 26);
  const [bentoTimerRunning, setBentoTimerRunning] = useState<boolean>(false);
  const [ledPower, setLedPower] = useState<boolean>(false);
  const [ledAudioSync, setLedAudioSync] = useState<boolean>(false);

  const lang: LaunchMeLang = (theme.language as LaunchMeLang) || 'it';
  const msg = getMessages(lang);

  useEffect(() => {
    if (!bentoTimerRunning || isAnimationPaused) return;
    const id = window.setInterval(() => {
      setBentoTimerSecs((prev) => {
        if (prev <= 1) {
          setBentoTimerRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [bentoTimerRunning, isAnimationPaused]);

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
    const offLed = subscribe(
      'event.iot.ledUpdated',
      (p: { power?: boolean; audio_sync_active?: boolean }) => {
        if (typeof p.power === 'boolean') setLedPower(p.power);
        if (typeof p.audio_sync_active === 'boolean') setLedAudioSync(p.audio_sync_active);
      },
    );
    const offDiskAlarm = subscribe(
      'event.memory.diskAlarm',
      (p: { message?: string; recommendation?: string; available_human?: string }) => {
        const msgText =
          p.message ||
          p.recommendation ||
          (p.available_human
            ? `Spazio disco basso (${p.available_human})`
            : 'Allarme spazio disco APFS');
        setActiveAlert(msgText);
        if (alertTimerRef.current !== null) {
          window.clearTimeout(alertTimerRef.current);
        }
        alertTimerRef.current = window.setTimeout(() => {
          setActiveAlert(null);
          alertTimerRef.current = null;
        }, 4500);
      },
    );
    return () => {
      offRun();
      offDone();
      offTr();
      offBarge();
      offLed();
      offDiskAlarm();
      if (alertTimerRef.current !== null) {
        window.clearTimeout(alertTimerRef.current);
        alertTimerRef.current = null;
      }
    };
  }, [subscribe]);

  // Inizializza lo stato LED Bojia all'autenticazione IPC
  useEffect(() => {
    if (!isAuthenticated) return;
    let cancelled = false;
    void call<{ power?: boolean; audio_sync_active?: boolean }>('iot.led.getStatus')
      .then((res) => {
        if (cancelled) return;
        const payload = res.result;
        if (payload && typeof payload.power === 'boolean') setLedPower(payload.power);
        if (payload && typeof payload.audio_sync_active === 'boolean') {
          setLedAudioSync(payload.audio_sync_active);
        }
      })
      .catch((err) => console.error('[DynamicNotch] iot.led.getStatus fallito:', err));
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, call]);

  const handleToggleLedPower = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      const next = !ledPower;
      setLedPower(next);
      if (!isAuthenticated) return;
      void call<{ power?: boolean }>('iot.led.setPower', { power: next })
        .then((res) => {
          if (typeof res.result?.power === 'boolean') setLedPower(res.result.power);
        })
        .catch((err) => console.error('[DynamicNotch] iot.led.setPower fallito:', err));
    },
    [ledPower, isAuthenticated, call],
  );

  const handleToggleLedAudioSync = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      const next = !ledAudioSync;
      setLedAudioSync(next);
      if (!isAuthenticated) return;
      const rpcMethod = next ? 'iot.led.startAudioSync' : 'iot.led.stopAudioSync';
      const params = next ? { mode: 'bass_pulse' } : {};
      void call<{ audio_sync_active?: boolean }>(rpcMethod, params)
        .then((res) => {
          if (typeof res.result?.audio_sync_active === 'boolean') {
            setLedAudioSync(res.result.audio_sync_active);
          }
        })
        .catch((err) => console.error(`[DynamicNotch] ${rpcMethod} fallito:`, err));
    },
    [ledAudioSync, isAuthenticated, call],
  );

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

  const springTransition = resolveAppleSpring(Boolean(prefersReduced), SPRING_NOTCH);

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
          maxWidth: 'calc(100vw - 16px)',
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
          hasNotch ? 'bg-black text-white' : 'ios27-specular-rim bg-black/88 text-white backdrop-blur-3xl shadow-2xl shadow-black/80'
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
                      setActiveTab('bento');
                    }}
                    className={`flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium transition-all ${
                      activeTab === 'bento'
                        ? 'bg-white/22 text-white font-bold'
                        : 'text-white/50 hover:text-white'
                    }`}
                  >
                    <LayoutGrid size={11} />
                    <span>Bento</span>
                  </button>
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

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={handleToggleLedPower}
                    aria-pressed={ledPower}
                    title="Accendi/Spegni LED Stanza (Bojia BLE)"
                    className={`flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium border transition-colors ${
                      ledPower
                        ? 'bg-amber-500/25 text-amber-200 border-amber-400/40'
                        : 'bg-white/[0.06] text-white/55 border-white/10 hover:text-white'
                    }`}
                  >
                    <Lightbulb size={10} />
                    <span>LED</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleToggleLedAudioSync}
                    aria-pressed={ledAudioSync}
                    title="Sincronia Bassi 30-140Hz (Bass Pulse)"
                    className={`flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium border transition-colors ${
                      ledAudioSync
                        ? 'bg-sky-500/25 text-sky-200 border-sky-400/40'
                        : 'bg-white/[0.06] text-white/55 border-white/10 hover:text-white'
                    }`}
                  >
                    <Activity size={10} />
                    <span>Bass Pulse</span>
                  </button>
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
              </div>

              {/* Contenuto Tab */}
              {activeTab === 'bento' ? (
                /* 5-Card LaunchMe Horizontal Bento Notch Strip */
                (() => {
                  const now = new Date();
                  const mins = Math.floor(bentoTimerSecs / 60).toString().padStart(2, '0');
                  const secs = (bentoTimerSecs % 60).toString().padStart(2, '0');
                  const durSecs = mediaInfo?.durationSecs || 212;
                  const posSecs = mediaInfo?.positionSecs || 64;
                  const posPct = Math.min(100, Math.round((posSecs / durSecs) * 100));
                  const fmtSec = (v: number) =>
                    `${Math.floor(v / 60)}:${Math.floor(v % 60).toString().padStart(2, '0')}`;
                  const city = theme.wallpaper?.weatherCity?.split(',')[0] || msg.defaultCity;
                  const quickApps = (apps.length > 0 ? apps : MOCK_APPS)
                    .filter((a) => !a.isHidden)
                    .slice(0, 6);

                  return (
                    <div className="grid grid-cols-[minmax(86px,110px)_minmax(136px,190px)_minmax(94px,110px)_minmax(56px,72px)_1fr] gap-1.5 sm:gap-2 w-full flex-1 min-h-0 items-stretch pt-0.5">
                      {/* 1. Timer Card */}
                      <div className="flex flex-col items-center justify-between p-2.5 rounded-2xl bg-white/[0.06] border border-amber-500/40 shadow-inner">
                        <span className="text-[10px] font-semibold text-white/60 tracking-wide">
                          Timer
                        </span>
                        <span className="text-2xl font-bold text-amber-400 tabular-nums tracking-tight leading-none">
                          {mins}:{secs}
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setBentoTimerRunning((prev) => !prev);
                            }}
                            className="w-6 h-6 rounded-full bg-amber-500/25 border border-amber-400/50 text-amber-300 flex items-center justify-center hover:bg-amber-500/40 active:scale-90 transition-all cursor-pointer"
                            title={bentoTimerRunning ? 'Pause Timer' : 'Start Timer'}
                          >
                            {bentoTimerRunning ? <Pause size={11} fill="currentColor" /> : <Play size={11} fill="currentColor" />}
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setBentoTimerRunning(false);
                              setBentoTimerSecs(19 * 60 + 26);
                            }}
                            className="w-6 h-6 rounded-full bg-white/10 text-white/65 hover:text-white flex items-center justify-center active:scale-90 transition-all cursor-pointer"
                            title="Reset Timer"
                          >
                            <RotateCcw size={10} />
                          </button>
                        </div>
                      </div>

                      {/* 2. Full-Bleed Music Card */}
                      <div className="relative flex flex-col justify-between p-2.5 rounded-2xl overflow-hidden bg-gradient-to-br from-sky-950 via-neutral-900 to-black border border-white/15">
                        {mediaInfo?.artworkUrl && (
                          <img
                            src={mediaInfo.artworkUrl}
                            alt={mediaInfo.title}
                            className="absolute inset-0 w-full h-full object-cover opacity-80"
                          />
                        )}
                        <div className="absolute inset-0 bg-gradient-to-t from-black/88 via-black/30 to-black/20 pointer-events-none" />

                        <div className="relative z-10 flex items-center gap-1.5 min-w-0">
                          <div className="w-5 h-5 rounded bg-white/15 shrink-0 overflow-hidden border border-white/20 flex items-center justify-center">
                            {mediaInfo?.artworkUrl ? (
                              <img src={mediaInfo.artworkUrl} alt="" className="w-full h-full object-cover" />
                            ) : (
                              <Music size={10} className="text-white/80" />
                            )}
                          </div>
                          <div className="min-w-0 leading-tight">
                            <p className="text-[10px] font-bold text-white truncate">
                              {mediaInfo?.artist || msg.noPlayer}
                            </p>
                            <p className="text-[8.5px] text-white/65 truncate">
                              {mediaInfo?.album || 'Apple Music'}
                            </p>
                          </div>
                        </div>

                        <div className="relative z-10 flex flex-col gap-1 mt-auto">
                          <p className="text-[11px] font-bold text-white truncate">
                            {mediaInfo?.title || msg.noTrack}
                          </p>
                          <div className="w-full h-1 bg-white/25 rounded-full overflow-hidden">
                            <div className="h-full bg-white rounded-full" style={{ width: `${posPct}%` }} />
                          </div>
                          <div className="flex items-center justify-between text-[9px] text-white/70 tabular-nums">
                            <span>{fmtSec(posSecs)}</span>
                            <div className="flex items-center gap-3">
                              <button
                                type="button"
                                onClick={handlePrev}
                                className="text-white/85 hover:text-white cursor-pointer"
                                title="Previous"
                              >
                                <SkipBack size={11} fill="currentColor" />
                              </button>
                              <button
                                type="button"
                                onClick={handleTogglePlay}
                                className="text-white hover:scale-110 transition-transform cursor-pointer"
                                title={isPlaying ? 'Pause' : 'Play'}
                              >
                                {isPlaying ? <Pause size={12} fill="currentColor" /> : <Play size={12} fill="currentColor" />}
                              </button>
                              <button
                                type="button"
                                onClick={handleNext}
                                className="text-white/85 hover:text-white cursor-pointer"
                                title="Next"
                              >
                                <SkipForward size={11} fill="currentColor" />
                              </button>
                            </div>
                            <span>{fmtSec(durSecs)}</span>
                          </div>
                        </div>
                      </div>

                      {/* 3. Quick Apps Grid (3x2) */}
                      <div className="grid grid-cols-3 grid-rows-2 gap-1 p-1.5 rounded-2xl bg-white/[0.06] border border-white/10 place-items-center">
                        {quickApps.map((app) => (
                          <button
                            key={app.id}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              void launchApp(app.path);
                            }}
                            title={app.name}
                            className="hover:scale-110 active:scale-90 transition-transform cursor-pointer flex items-center justify-center"
                          >
                            <MacAppSquircleIcon
                              name={app.name}
                              category={app.category}
                              size={26}
                              appearance={theme.iconAppearance}
                              tintColorHex={theme.glassTintColorHex}
                            />
                          </button>
                        ))}
                      </div>

                      {/* 4. Date Stack Card */}
                      <div className="flex flex-col items-center justify-center p-2 rounded-2xl bg-white/[0.06] border border-white/10 text-center">
                        <div className="flex items-center gap-1 text-[10px] font-bold tracking-tight">
                          <span className="text-rose-400">{formatShortWeekday(now, lang)}</span>
                          <span className="text-white/90">{formatShortMonth(now, lang)}</span>
                        </div>
                        <span className="text-3xl font-black text-white leading-none mt-1 tabular-nums">
                          {now.getDate()}
                        </span>
                      </div>

                      {/* 5. Editorial Weather Card */}
                      <div className="flex flex-col justify-between p-2.5 rounded-2xl bg-white/[0.06] border border-white/10">
                        <div className="text-[13px] font-bold leading-snug tracking-tight">
                          <span className="text-white tabular-nums">21°</span>{' '}
                          <span className="text-white/45 font-semibold">{msg.nowIn}</span>{' '}
                          <span className="text-white">{city}</span>{' '}
                          <span className="text-white/45 font-semibold">{msg.feels}</span>{' '}
                          <span className="text-white tabular-nums">22°</span>
                        </div>
                        <div className="flex items-center justify-between text-[10px] text-white/65">
                          <span>Clear</span>
                          <span className="text-amber-300 font-semibold tabular-nums">23° / 15°</span>
                        </div>
                      </div>
                    </div>
                  );
                })()
              ) : activeTab === 'shelf' ? (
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
