import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { resolveAppleSpring, SPRING_NOTCH } from '@/lib/appleSprings';
import {
  AlignLeft,
  CheckCircle2,
  ClipboardPaste,
  Clock,
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudLightning,
  CloudMoon,
  CloudRain,
  CloudSun,
  Disc3,
  FolderDown,
  Info,
  Layers,
  LayoutGrid,
  Lightbulb,
  Moon,
  Music,
  Pause,
  Pipette,
  Play,
  RotateCcw,
  Settings,
  SkipBack,
  SkipForward,
  Snowflake,
  Sun,
  Trash2,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import { useVisibilityPause } from '@/context/VisibilityPauseContext';
import { useShellSharedStore } from '@/stores/useShellSharedStore';
import { retainMediaSubscription, useSystemMediaStore } from '@/stores/useSystemMediaStore';
import { useInterpolatedPlayback } from '@/hooks/useInterpolatedPlayback';
import { useAnimatedArtwork } from '@/hooks/useAnimatedArtwork';
import { AnimatedCover } from '@/components/music/AnimatedCover';
import { useDominantColors } from '@/components/music/useDominantColors';
import { usePreferencesStore } from '@/stores/usePreferencesStore';
import { useAppleStyleSwitchStore } from '@/stores/useAppleStyleSwitchStore';
import { useNotchWeather } from './hooks/useNotchWeather';
import {
  BENTO_WIDGET_WIDTHS,
  DEFAULT_BENTO_WIDGETS,
  DEFAULT_NOTCH_TABS,
  computeNotchDimensions,
  isPointerInNotchZone,
  type BentoWidgetId,
  type NotchTab,
  type NotchVisualState,
} from './notchGeometry';
import {
  getSystemVolume,
  getUniHubUpcomingEvents,
  launchApp,
  mediaNextTrack,
  mediaPlayPause,
  mediaPreviousTrack,
  mediaSeek,
  onNotchHoverEnter,
  onNotchHoverLeave,
  openVinylStudio,
  setNotchExpanded,
  setSystemVolume,
  type UniCalendarEvent,
} from '@/services/tauriBridge';
import { AppIcon } from '@/components/grid/AppIcon';
import { MOCK_APPS } from '@/dev/mockApps';
import {
  formatShortMonth,
  formatShortWeekday,
  getMessages,
  type LaunchMeLang,
} from '@/i18n/launchmeLocale';
import { useIPCBridge } from '@/context/IPCBridgeContext';
import { invokeJarvis, onJarvisInvoke, type JarvisInvokeSource } from '@/services/jarvisBridge';
import { speakJarvis, startWakeWordListener, stopJarvisSpeech } from '@/services/jarvisVoiceEngine';
import { SubagentAvatars, type PendingAgentApproval, type SubagentRole, type SubagentStatus } from './SubagentAvatars';
import { JarvisPet, type JarvisPetActivity, type JarvisPetMood, type JarvisPetProfile } from './JarvisPet';
import { PocketShelf } from './PocketShelf';
import { PrecisionTimer, type TimerMode } from './PrecisionTimer';
import { ColorSamplingHub } from './ColorSamplingHub';
import { LedControlPanel, hexToRgb, pickBestVinylColor } from './LedControlPanel';
import {
  NotchConfigPanel,
  type CalendarWidgetSize,
  type NotchConfigurableTab,
} from './NotchConfigPanel';
import {
  useNightLabV2Store,
  type BinauralRoomId,
  type HeadphoneEqPresetId,
} from '@/stores/useNightLabV2Store';
import type { MediaTrackInfo, NotchMetrics } from '~types';

export {
  BENTO_WIDGET_WIDTHS,
  DEFAULT_BENTO_WIDGETS,
  DEFAULT_NOTCH_TABS,
  computeNotchDimensions,
  isPointerInNotchZone,
  type BentoWidgetId,
  type NotchTab,
  type NotchVisualState,
};

function renderWeatherIcon(iconName: string) {
  switch (iconName) {
    case 'Sun':
      return <Sun size={15} className="text-amber-300 shrink-0" />;
    case 'Moon':
      return <Moon size={15} className="text-indigo-300 shrink-0" />;
    case 'CloudSun':
      return <CloudSun size={15} className="text-amber-200 shrink-0" />;
    case 'CloudMoon':
      return <CloudMoon size={15} className="text-indigo-200 shrink-0" />;
    case 'CloudRain':
      return <CloudRain size={15} className="text-sky-300 shrink-0" />;
    case 'CloudDrizzle':
      return <CloudDrizzle size={15} className="text-teal-300 shrink-0" />;
    case 'CloudLightning':
      return <CloudLightning size={15} className="text-yellow-300 shrink-0" />;
    case 'Snowflake':
      return <Snowflake size={15} className="text-sky-200 shrink-0" />;
    case 'CloudFog':
      return <CloudFog size={15} className="text-zinc-300 shrink-0" />;
    case 'Cloud':
    default:
      return <Cloud size={15} className="text-slate-300 shrink-0" />;
  }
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
  const notchMode = useAppleStyleSwitchStore((s) => s.notchMode);
  const rawNotchMetrics = useShellSharedStore((s) => s.notchMetrics);
  const lastNotice = useShellSharedStore((s) => s.lastNotice);
  const apps = useShellSharedStore((s) => s.apps);
  const theme = useShellSharedStore((s) => s.theme);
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
  const [hangingScreenshots, setHangingScreenshots] = useState<
    Array<{ id: string; name: string; path: string; size_kb: number; time_label: string; preview_data_url: string }>
  >([]);
  const [pendingCalendarProposal, setPendingCalendarProposal] = useState<{
    id: string;
    title: string;
    date_label: string;
    time_label: string;
    sender: string;
  } | null>(null);
  const [wakeWordEnabled, setWakeWordEnabled] = useState<boolean>(true);

  const storeMediaInfo = useSystemMediaStore((s) => s.mediaInfo);
  const refreshMediaNow = useSystemMediaStore((s) => s.refreshNow);
  const mediaInfo: MediaTrackInfo | null = isSimMedia
    ? {
        state: 'playing',
        title: 'How Deep Is Your Love',
        artist: 'Calvin Harris & Disciples',
        album: 'Motion',
        player: 'spotify',
        durationSecs: 212,
        positionSecs: 64,
      }
    : storeMediaInfo;
  const [activeAlert, setActiveAlert] = useState<string | null>(null);
  const [bridgePetMood, setBridgePetMood] = useState<JarvisPetMood>('happy');
  const [petProfile, setPetProfile] = useState<JarvisPetProfile | null>(() => {
    try {
      const raw = localStorage.getItem('jlauncheros_pet_profile');
      return raw ? (JSON.parse(raw) as JarvisPetProfile) : null;
    } catch {
      return null;
    }
  });
  const [petActivity, setPetActivity] = useState<JarvisPetActivity>('idle');
  const [petAnimations, setPetAnimations] = useState<Record<string, string>>({});
  const petActivityTimerRef = useRef<number | null>(null);
  const [isMediaExpanded, setIsMediaExpanded] = useState(false);
  const { animatedUrl: notchAnimatedArtworkUrl } = useAnimatedArtwork({
    artist: mediaInfo?.artist,
    album: mediaInfo?.album,
    title: mediaInfo?.title,
    enabled: isMediaExpanded && Boolean(mediaInfo?.artworkUrl),
  });
  const [activeTab, setActiveTab] = useState<NotchTab>('bento');
  const [timerMode, setTimerMode] = useState<TimerMode>('countdown');
  const [timerDurationMins, setTimerDurationMins] = useState<number>(5);
  const [bentoTimerSecs, setBentoTimerSecs] = useState<number>(5 * 60);
  const [bentoTimerRunning, setBentoTimerRunning] = useState<boolean>(false);
  const [ledPower, setLedPower] = useState<boolean>(false);
  const [ledAudioSync, setLedAudioSync] = useState<boolean>(false);
  const [autoVinylSync, setAutoVinylSync] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('jlauncheros_led_auto_vinyl_v1');
      if (saved === 'false') return false;
      if (saved === 'true') return true;
    } catch {
      // ignore storage error
    }
    return true;
  });
  const handleChangeAutoVinylSync = useCallback((next: boolean) => {
    setAutoVinylSync(next);
    try {
      localStorage.setItem('jlauncheros_led_auto_vinyl_v1', String(next));
    } catch {
      // ignore storage error
    }
  }, []);
  const vinylPalette = useDominantColors(mediaInfo?.artworkUrl ?? undefined);
  const effectiveVinylHex = pickBestVinylColor(vinylPalette);
  const [enabledTabs, setEnabledTabs] = useState<NotchConfigurableTab[]>(() => {
    try {
      const raw = localStorage.getItem('jlauncheros_notch_tabs_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed as NotchConfigurableTab[];
        }
      }
    } catch {
      // ignore storage error
    }
    return DEFAULT_NOTCH_TABS;
  });
  const handleChangeEnabledTabs = useCallback(
    (next: NotchConfigurableTab[]) => {
      const safe = next.length > 0 ? next : ['bento' as NotchConfigurableTab];
      setEnabledTabs(safe);
      if (activeTab !== 'settings' && activeTab !== 'led' && activeTab !== 'ross' && !safe.includes(activeTab)) {
        setActiveTab(safe[0] ?? 'bento');
      }
      void usePreferencesStore.getState().patch({ jlauncheros_notch_tabs_v1: safe });
    },
    [activeTab],
  );
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const params = new URLSearchParams(window.location.search);
    const devTab = params.get('devNotchTab');
    if (devTab && ['bento', 'shelf', 'ross', 'timer', 'led', 'media', 'colors', 'settings'].includes(devTab)) {
      setIsMediaExpanded(true);
      setActiveTab(devTab as typeof activeTab);
    }
    const devState = params.get('devState');
    if (devState === 'timer') {
      setBentoTimerRunning(true);
    } else if (devState === 'ross') {
      setPetActivity('thinking');
    }
  }, []);
  const [bentoWidgets, setBentoWidgets] = useState<BentoWidgetId[]>(() => {
    try {
      const raw = localStorage.getItem('jlauncheros_notch_bento_widgets_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const isLegacyDefault =
            parsed.length === 5 &&
            parsed[0] === 'timer' &&
            parsed[1] === 'music' &&
            parsed[2] === 'apps' &&
            parsed[3] === 'calendar' &&
            parsed[4] === 'weather';
          return isLegacyDefault ? DEFAULT_BENTO_WIDGETS : (parsed as BentoWidgetId[]);
        }
      }
    } catch {
      // ignore storage error
    }
    return DEFAULT_BENTO_WIDGETS;
  });
  const handleChangeBentoWidgets = useCallback((next: BentoWidgetId[]) => {
    const safe = next.length > 0 ? next : ['timer' as BentoWidgetId];
    setBentoWidgets(safe);
    void usePreferencesStore.getState().patch({ jlauncheros_notch_bento_widgets_v1: safe });
  }, []);
  const [quickAppIds, setQuickAppIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('jlauncheros_notch_quick_apps_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed.filter((x): x is string => typeof x === 'string').slice(0, 6);
      }
    } catch {
      // ignore storage error
    }
    return [];
  });
  const handleChangeQuickApps = useCallback((ids: string[]) => {
    const next = ids.slice(0, 6);
    setQuickAppIds(next);
    void usePreferencesStore.getState().patch({ jlauncheros_notch_quick_apps_v1: next });
  }, []);
  const [calendarSize, setCalendarSize] = useState<CalendarWidgetSize>(() => {
    try {
      const saved = localStorage.getItem('jlauncheros_notch_calendar_size_v1');
      if (saved === '1x1' || saved === '2x1') return saved;
    } catch {
      // ignore storage error
    }
    return '2x1';
  });
  const handleChangeCalendarSize = useCallback((sz: CalendarWidgetSize) => {
    setCalendarSize(sz);
    void usePreferencesStore.getState().patch({ jlauncheros_notch_calendar_size_v1: sz });
  }, []);
  const [uniEvents, setUniEvents] = useState<UniCalendarEvent[]>([]);
  const nextUniEvent = React.useMemo(() => {
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const monthsIt: Record<string, number> = {
      gen: 0, feb: 1, mar: 2, apr: 3, mag: 4, giu: 5,
      lug: 6, ago: 7, set: 8, ott: 9, nov: 10, dic: 11,
    };
    return uniEvents.find((ev) => {
      const anyEv = ev as UniCalendarEvent & { dateISO?: string; date?: string };
      const iso = anyEv.dateISO || anyEv.date;
      if (iso && /^\d{4}-\d{2}-\d{2}/.test(iso)) {
        const d = new Date(iso.slice(0, 10) + 'T00:00:00');
        return !Number.isNaN(d.getTime()) && d.getTime() >= todayStart;
      }
      const m = ev.dayLabel?.trim().match(/^(\d{1,2})\s+([A-Za-z]{3})/);
      if (m) {
        const day = Number(m[1]);
        const mon = monthsIt[(m[2] ?? '').toLowerCase()];
        if (mon !== undefined) {
          const d = new Date(now.getFullYear(), mon, day).getTime();
          return d >= todayStart;
        }
      }
      return true;
    });
  }, [uniEvents]);
  const [audioProfile, setAudioProfile] = useState<'studio' | 'cinema' | 'club' | 'cuffie'>(() => {
    try {
      const saved = localStorage.getItem('jlauncheros_audio_profile_v1');
      if (saved === 'studio' || saved === 'cinema' || saved === 'club' || saved === 'cuffie') {
        return saved;
      }
    } catch {
      // ignore storage error
    }
    return 'studio';
  });
  const [systemVolume, setSystemVolumeState] = useState<number>(65);
  const volumeTimerRef = useRef<number | null>(null);
  const latestVolumeRef = useRef<number>(65);

  const scheduleSystemVolume = useCallback((nextVol: number, immediate = false) => {
    const clamped = Math.max(0, Math.min(100, Math.round(nextVol)));
    latestVolumeRef.current = clamped;
    setSystemVolumeState(clamped);
    if (immediate) {
      if (volumeTimerRef.current !== null) {
        window.clearTimeout(volumeTimerRef.current);
        volumeTimerRef.current = null;
      }
      window.dispatchEvent(new CustomEvent('jlauncheros:system-volume-changed', { detail: clamped }));
      void setSystemVolume(clamped);
      return;
    }
    if (volumeTimerRef.current !== null) return;
    volumeTimerRef.current = window.setTimeout(() => {
      volumeTimerRef.current = null;
      const target = latestVolumeRef.current;
      window.dispatchEvent(new CustomEvent('jlauncheros:system-volume-changed', { detail: target }));
      void setSystemVolume(target);
    }, 70);
  }, []);
  const [teleprompterText, setTeleprompterText] = useState<string>(() => {
    try {
      return (
        localStorage.getItem('jlauncheros_teleprompter_text') ||
        'Benvenuti in JLauncherOS vNext. Usa questo Teleprompter sotto la tacca per esami orali UniBa ITPS, demo o pitch rapidi senza staccare lo sguardo dalla webcam.'
      );
    } catch {
      return 'Benvenuti in JLauncherOS vNext Teleprompter.';
    }
  });
  const [teleprompterPlaying, setTeleprompterPlaying] = useState<boolean>(false);
  const [teleprompterSpeed, setTeleprompterSpeed] = useState<number>(1);
  const [teleprompterOffset, setTeleprompterOffset] = useState<number>(0);
  const [pendingAgentApprovals, setPendingAgentApprovals] = useState<PendingAgentApproval[]>([]);
  const bridgeApprovalIdsRef = useRef<Set<string>>(new Set());
  const pendingApprovalCountRef = useRef(0);
  const [unihubDeadlineLabel, setUnihubDeadlineLabel] = useState<string | null>(null);
  const [rossActionFeedback, setRossActionFeedback] = useState<string | null>(null);
  const [rossPendingType, setRossPendingType] = useState<'ross.ask' | 'ross.briefing.request' | 'ross.reminder.create' | null>(null);
  const rossPendingTimerRef = useRef<number | null>(null);
  const localBriefingCacheRef = useRef<{ text: string; updatedAt: number } | null>(null);

  useEffect(() => {
    if (activeTab !== 'ross') return;
    let cancelled = false;
    void (call('unihub.getState', {}) as Promise<Record<string, any>>)
      .then((res) => {
        if (cancelled) return;
        const overview = res?.academic_overview as Record<string, any> | undefined;
        const state = res?.state as Record<string, any> | undefined;
        const deadlines = (overview?.deadlines ?? state?.deadlines ?? []) as Array<Record<string, any>>;
        const first = deadlines[0];
        if (first && (first.title || first.course || first.name)) {
          const title = String(first.title ?? first.name ?? first.course).trim();
          const date = first.date || first.due_date ? ` · ${String(first.date ?? first.due_date).trim()}` : '';
          setUnihubDeadlineLabel(`${title}${date}`);
        } else {
          setUnihubDeadlineLabel(null);
        }
      })
      .catch(() => {
        if (!cancelled) setUnihubDeadlineLabel(null);
      });
    return () => {
      cancelled = true;
    };
  }, [activeTab, call]);

  useEffect(() => {
    let cancelled = false;
    void (call('pet.getCachedState', {}) as Promise<Record<string, any>>)
      .then((res) => {
        if (cancelled || !res) return;
        const cachedProfile = res.profile as JarvisPetProfile | null | undefined;
        const cachedAnims = res.animations as Record<string, string> | undefined;
        if (cachedProfile) {
          setPetProfile((prev) => prev ?? cachedProfile);
        }
        if (cachedAnims && Object.keys(cachedAnims).length > 0) {
          setPetAnimations((prev) => (Object.keys(prev).length > 0 ? prev : cachedAnims));
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [call]);

  const buildLocalBriefingText = useCallback(() => {
    const impegno = nextUniEvent
      ? `${nextUniEvent.course} (${nextUniEvent.timeSlot.split('-')[0]?.trim()})`
      : 'Nessun impegno oggi';
    const unihub = unihubDeadlineLabel ?? 'Nessuna scadenza UniHub';
    return `Briefing locale: ${impegno} · ${unihub}`;
  }, [nextUniEvent, unihubDeadlineLabel]);

  const sendRossRequest = useCallback(
    async (type: 'ross.ask' | 'ross.briefing.request' | 'ross.reminder.create', text?: string) => {
      if (rossPendingType !== null) return;
      setRossPendingType(type);
      setPetActivity('thinking');
      setRossActionFeedback('Ross sta preparando...');

      if (type === 'ross.briefing.request') {
        const now = Date.now();
        const cached = localBriefingCacheRef.current;
        const briefingText = cached && now - cached.updatedAt < 60_000 ? cached.text : buildLocalBriefingText();
        localBriefingCacheRef.current = { text: briefingText, updatedAt: now };
        setActiveAlert(briefingText);
        if (alertTimerRef.current) window.clearTimeout(alertTimerRef.current);
        alertTimerRef.current = window.setTimeout(() => setActiveAlert(null), 6500);
      }

      if (rossPendingTimerRef.current !== null) {
        window.clearTimeout(rossPendingTimerRef.current);
      }
      rossPendingTimerRef.current = window.setTimeout(() => {
        setRossPendingType(null);
        setPetActivity((prev) => (prev === 'thinking' ? 'idle' : prev));
        setRossActionFeedback(type === 'ross.briefing.request' ? 'Versione locale' : 'In attesa di Ross');
        rossPendingTimerRef.current = null;
      }, 8000);

      try {
        await call('ross.enqueueRequest', { type, text });
        if (type === 'ross.briefing.request') {
          setRossActionFeedback('Briefing locale · attesa Ross');
        } else {
          setRossActionFeedback('Richiesta inviata a Ross');
        }
      } catch {
        if (rossPendingTimerRef.current !== null) {
          window.clearTimeout(rossPendingTimerRef.current);
          rossPendingTimerRef.current = null;
        }
        setRossPendingType(null);
        setPetActivity('idle');
        setRossActionFeedback(type === 'ross.briefing.request' ? 'Versione locale' : 'Daemon locale non raggiungibile');
      }
    },
    [buildLocalBriefingText, call, rossPendingType]
  );

  useEffect(() => {
    const unsubApproval = subscribe(
      'event.agent.approvalRequested',
      (params: { task_id?: string; role?: SubagentRole; label?: string }) => {
        if (!params?.task_id) return;
        setPendingAgentApprovals((prev) => [
          {
            id: params.task_id!,
            role: params.role ?? 'CodeDevAgent',
            label: params.label ?? 'Approva task agente',
          },
          ...prev.filter((a) => a.id !== params.task_id),
        ]);
      },
    );
    const unsubBridge = subscribe(
      'event.bridge.confirmationRequested',
      (params: { id?: string; type?: string }) => {
        if (!params?.id) return;
        bridgeApprovalIdsRef.current.add(params.id);
        pendingApprovalCountRef.current += 1;
        setPendingAgentApprovals((prev) => [
          {
            id: params.id!,
            role: 'CodeDevAgent',
            label: `Jarvis: ${params.type ?? 'azione'}`,
          },
          ...prev.filter((a) => a.id !== params.id),
        ]);
        // La conferma deve essere visibile anche senza card Jarvis aperta:
        // alert persistente finché l'utente approva o rifiuta.
        setActiveAlert(`Conferma: ${params.type ?? 'azione'}`);
        if (alertTimerRef.current !== null) {
          window.clearTimeout(alertTimerRef.current);
          alertTimerRef.current = null;
        }
      },
    );
    return () => {
      unsubApproval();
      unsubBridge();
    };
  }, [subscribe]);

  const handleResolveAgentApproval = useCallback(
    (id: string, decision: 'approve' | 'reject') => {
      setPendingAgentApprovals((prev) => {
        const next = prev.filter((a) => a.id !== id);
        pendingApprovalCountRef.current = next.length;
        if (next.length === 0) {
          setActiveAlert(null);
        } else {
          setActiveAlert(`Conferma: ${next[0]?.label.replace(/^Jarvis: /, '') ?? 'azione'}`);
        }
        return next;
      });
      if (!isAuthenticated) return;
      if (bridgeApprovalIdsRef.current.delete(id)) {
        void call('bridge.resolveConfirmation', { intent_id: id, decision }).catch(() => {});
      } else {
        void call('agent.resolveApproval', { task_id: id, decision }).catch(() => {});
      }
    },
    [call, isAuthenticated],
  );

  useEffect(() => {
    if (!teleprompterPlaying || isAnimationPaused || activeTab !== 'teleprompter' || !isMediaExpanded) {
      return;
    }
    let rafId: number | null = null;
    let lastTs = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;
      setTeleprompterOffset((prev) => prev + dt * 26 * teleprompterSpeed);
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, [teleprompterPlaying, teleprompterSpeed, isAnimationPaused, activeTab, isMediaExpanded]);

  useEffect(() => {
    const onVolumeSync = (ev: Event) => {
      const next = (ev as CustomEvent<number>).detail;
      if (typeof next === 'number' && Number.isFinite(next)) {
        latestVolumeRef.current = next;
        setSystemVolumeState(next);
      }
    };
    window.addEventListener('jlauncheros:system-volume-changed', onVolumeSync);
    return () => {
      window.removeEventListener('jlauncheros:system-volume-changed', onVolumeSync);
      if (volumeTimerRef.current !== null) {
        window.clearTimeout(volumeTimerRef.current);
        volumeTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    let active = true;
    void getSystemVolume().then((v) => {
      if (active) {
        latestVolumeRef.current = v;
        setSystemVolumeState(v);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    void getUniHubUpcomingEvents().then((list) => {
      if (active) setUniEvents(list);
    });
    return () => {
      active = false;
    };
  }, []);

  // Funzione #2 (Glance Hanging Screenshots) & #4 (Pending Calendar Proposals) + Wake-Word "Hey Jarvis"
  useEffect(() => {
    if (!isAuthenticated || isAnimationPaused) return;
    let active = true;
    const pollSecretaryAndShots = async () => {
      try {
        const shotsRes = await call<{
          screenshots?: Array<{ id: string; name: string; path: string; size_kb: number; time_label: string; preview_data_url: string }>;
        }>('system.getHangingScreenshots');
        if (active && shotsRes.result?.screenshots) {
          setHangingScreenshots(shotsRes.result.screenshots.slice(0, 2));
        }
        const secRes = await call<{
          calendar_proposals?: Array<{
            id: string;
            title: string;
            date_label: string;
            time_label: string;
            sender: string;
            status: string;
          }>;
        }>('system.getSecretaryHub');
        if (active && secRes.result?.calendar_proposals) {
          const firstPending = secRes.result.calendar_proposals.find((p) => p.status === 'pending') || null;
          setPendingCalendarProposal(firstPending);
        }
      } catch {
        // ignore offline polling errors
      }
    };
    void pollSecretaryAndShots();
    const iv = window.setInterval(() => void pollSecretaryAndShots(), 15000);
    return () => {
      active = false;
      window.clearInterval(iv);
    };
  }, [isAuthenticated, isAnimationPaused, call]);

  useEffect(() => {
    if (!wakeWordEnabled) return;
    const stop = startWakeWordListener(
      (spokenCmd) => {
        const low = spokenCmd.toLowerCase();
        if (low.includes('chiamami') || low.includes('chiama il mio telefono')) {
          void call('system.triggerPhoneCall', {
            message: 'Eccomi Umberto! Mi hai svegliato con la voce sul Mac e ora ti sto chiamando sul telefono!',
            reason: 'Comando Vocale Hey Jarvis',
          });
          return;
        }
        void invokeJarvis(spokenCmd, 'voice');
      },
      () => {
        setIsMediaExpanded(true);
      },
    );
    return () => stop();
  }, [wakeWordEnabled, call]);

  // Scorciatoia Hold-to-Talk Stile Atticus (Ctrl + Option + Spazio)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.altKey && e.code === 'Space') {
        e.preventDefault();
        void speakJarvis('Dimmi Umberto, ti ascolto.', { forceVip: true });
        setIsMediaExpanded(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  const weatherReport = useNotchWeather(isAnimationPaused, theme.wallpaper?.weatherCity);
  const v2Enabled = useNightLabV2Store((s) => s.enabled);
  const v2Notch = useNightLabV2Store((s) => s.features.notchEqWeatherTimer);
  const binauralRoom = useNightLabV2Store((s) => s.binauralRoom);
  const setBinauralRoom = useNightLabV2Store((s) => s.setBinauralRoom);
  const headphoneEqPreset = useNightLabV2Store((s) => s.headphoneEqPreset);
  const setHeadphoneEqPreset = useNightLabV2Store((s) => s.setHeadphoneEqPreset);

  const lang: LaunchMeLang = (theme.language as LaunchMeLang) || 'it';
  const msg = getMessages(lang);

  const handleTimerModeChange = useCallback(
    (nextMode: TimerMode) => {
      setBentoTimerRunning(false);
      setTimerMode(nextMode);
      setBentoTimerSecs(nextMode === 'stopwatch' ? 0 : timerDurationMins * 60);
    },
    [timerDurationMins],
  );

  const handleTimerSetMinutes = useCallback((mins: number) => {
    const clamped = Math.max(1, Math.min(60, Math.round(mins)));
    setBentoTimerRunning(false);
    setTimerMode('countdown');
    setTimerDurationMins(clamped);
    setBentoTimerSecs(clamped * 60);
  }, []);

  const handleTimerReset = useCallback(() => {
    setBentoTimerRunning(false);
    setBentoTimerSecs(timerMode === 'stopwatch' ? 0 : timerDurationMins * 60);
  }, [timerMode, timerDurationMins]);

  useEffect(() => {
    if (!bentoTimerRunning || isAnimationPaused) return;
    const id = window.setInterval(() => {
      setBentoTimerSecs((prev) => {
        if (timerMode === 'stopwatch') {
          return prev + 1;
        }
        if (prev <= 1) {
          setBentoTimerRunning(false);
          setActiveAlert('Timer completato!');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [bentoTimerRunning, timerMode, isAnimationPaused]);

  const alertTimerRef = useRef<number | null>(null);
  const hoverCloseTimerRef = useRef<number | null>(null);
  const openedByHoverRef = useRef<boolean>(false);
  const jarvisCardRef = useRef<JarvisCard | null>(null);
  jarvisCardRef.current = jarvisCard;

  // Monitor globale macOS (Cocoa): apertura/chiusura Notch affidabile anche in background
  useEffect(() => {
    let unlistenEnter: (() => void) | undefined;
    let unlistenLeave: (() => void) | undefined;
    let cancelled = false;

    void onNotchHoverEnter(() => {
      if (hoverCloseTimerRef.current !== null) {
        window.clearTimeout(hoverCloseTimerRef.current);
        hoverCloseTimerRef.current = null;
      }
      if (jarvisCardRef.current) return;
      setIsMediaExpanded((prev) => {
        if (!prev) {
          openedByHoverRef.current = true;
          return true;
        }
        return prev;
      });
    }).then((fn) => {
      if (cancelled) fn();
      else unlistenEnter = fn;
    });

    void onNotchHoverLeave(() => {
      if (jarvisCardRef.current) return;
      if (openedByHoverRef.current) {
        openedByHoverRef.current = false;
        setIsMediaExpanded(false);
      }
    }).then((fn) => {
      if (cancelled) fn();
      else unlistenLeave = fn;
    });

    return () => {
      cancelled = true;
      unlistenEnter?.();
      unlistenLeave?.();
    };
  }, []);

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

  // Invocazione JARVIS (⇧J dal Launcher o voce): controlla prima learned_shortcuts, poi dispatch sul subagente
  useEffect(() => {
    let unlisten: (() => void) | undefined;
    let cancelled = false;
    onJarvisInvoke((p) => {
      setJarvisCard({ prompt: p.prompt, answer: '', status: 'thinking', source: p.source });
      void (async () => {
        try {
          const shortcutRes = await call<{
            matched?: boolean;
            shortcut?: { trigger?: string; description?: string };
            frontend_actions?: Array<{ type?: string; target?: string; minutes?: number }>;
          }>('system.executeLearnedShortcut', { query: p.prompt });

          if (shortcutRes.result?.matched) {
            for (const act of shortcutRes.result.frontend_actions ?? []) {
              if (act.type === 'start_timer') {
                const mins = Math.max(1, Number(act.minutes) || 45);
                setTimerMode('countdown');
                setTimerDurationMins(mins);
                setBentoTimerSecs(mins * 60);
                setBentoTimerRunning(true);
              }
            }
            const scDesc =
              shortcutRes.result.shortcut?.description ||
              shortcutRes.result.shortcut?.trigger ||
              p.prompt;
            const scText = `⚡ Routine eseguita: ${scDesc}`;
            setJarvisCard((prev) => (prev ? { ...prev, answer: scText, status: 'done' } : prev));
            if (p.source === 'voice') {
              void speakJarvis(`Ho avviato la routine ${shortcutRes.result.shortcut?.trigger ?? ''}`);
            }
            return;
          }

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
        if (pendingApprovalCountRef.current > 0) return;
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
    const showBridgeAlert = (message: string) => {
      // Una conferma in attesa ha priorità: gli alert normali non devono
      // sovrascrivere il banner con i pulsanti Approva/Rifiuta.
      if (pendingApprovalCountRef.current > 0) return;
      setActiveAlert(message);
      if (alertTimerRef.current !== null) {
        window.clearTimeout(alertTimerRef.current);
      }
      alertTimerRef.current = window.setTimeout(() => {
        setActiveAlert(null);
        alertTimerRef.current = null;
      }, 6000);
    };
    const offBridgeNotification = subscribe(
      'event.bridge.notification',
      (p: { title?: string; body?: string; mood?: JarvisPetMood }) => {
        if (p.mood) setBridgePetMood(p.mood);
        const message = [p.title, p.body].filter(Boolean).join(': ');
        if (message) showBridgeAlert(message);
      },
    );
    if (import.meta.env.DEV) {
      let lastTs = 0;
      window.setInterval(async () => {
        try {
          const res = await fetch(`/.dev-notch-preview.json?t=${Date.now()}`, { cache: 'no-store' });
          if (!res.ok) return;
          const data = (await res.json()) as { tab?: string; state?: string; ts?: number };
          if (!data.ts || data.ts === lastTs) return;
          lastTs = data.ts;
          (window as Window & { __DEV_SHELF_SAMPLE__?: boolean }).__DEV_SHELF_SAMPLE__ = data.state === 'shelf_sample';
          if (data.tab && ['bento', 'shelf', 'ross', 'timer', 'led', 'media', 'colors', 'settings'].includes(data.tab)) {
            setActiveTab(data.tab as NotchTab);
            setIsMediaExpanded(true);
          }
        } catch {
          // ignore missing dev preview file
        }
      }, 500);
    }
    const offDevNotchPreview = import.meta.env.DEV
      ? subscribe(
          'event.dev.notchPreview',
          (p: {
            tab?: string;
            expanded?: boolean;
            timerRunning?: boolean;
            petActivity?: JarvisPetActivity;
          }) => {
            if (typeof p.expanded === 'boolean') setIsMediaExpanded(p.expanded);
            if (p.tab && ['bento', 'shelf', 'ross', 'timer', 'led', 'media', 'colors', 'settings'].includes(p.tab)) {
              setActiveTab(p.tab as typeof activeTab);
            }
            if (typeof p.timerRunning === 'boolean') setBentoTimerRunning(p.timerRunning);
            if (p.petActivity) setPetActivity(p.petActivity);
          },
        )
      : () => {};
    void offDevNotchPreview;
    const offBridgeFocusPlan = subscribe(
      'event.bridge.focusPlanReady',
      (p: { date?: string; summary?: string; blocks?: unknown[] }) => {
        const blocks = Array.isArray(p.blocks) ? p.blocks.length : 0;
        showBridgeAlert(
          p.summary ||
            `Piano Focus pronto${p.date ? ` per ${p.date}` : ''}${blocks ? ` (${blocks} blocchi)` : ''}`,
        );
      },
    );
    const offBridgeCleanup = subscribe(
      'event.bridge.cleanupProposal',
      (p: { summary?: string }) => {
        showBridgeAlert(p.summary ? `Pulizia proposta: ${p.summary}` : 'Proposta di pulizia disco da Jarvis');
      },
    );
    const offBridgePetProfile = subscribe(
      'event.bridge.petProfile',
      (p: JarvisPetProfile) => {
        if (!p?.name) return;
        setPetProfile(p);
        try {
          localStorage.setItem('jlauncheros_pet_profile', JSON.stringify(p));
        } catch {
          // Profilo solo in memoria se localStorage non è disponibile.
        }
        showBridgeAlert(`${p.name} è arrivato nella Dynamic Notch`);
      },
    );
    const offBridgePetAvatar = subscribe(
      'event.bridge.petAvatar',
      (p: { name?: string; mime?: string; image_base64?: string }) => {
        if (!p?.name || !p.mime || !p.image_base64) return;
        setPetProfile((prev) => {
          const nextProfile: JarvisPetProfile = {
            ...(prev ?? { name: p.name! }),
            name: p.name!,
            avatar_data_url: `data:${p.mime};base64,${p.image_base64}`,
          };
          try {
            localStorage.setItem('jlauncheros_pet_profile', JSON.stringify(nextProfile));
          } catch {
            // Avatar solo in memoria se localStorage non è disponibile.
          }
          return nextProfile;
        });
        showBridgeAlert(`${p.name} è arrivato nella Dynamic Notch`);
      },
    );
    const offBridgePetAnimation = subscribe(
      'event.bridge.petAnimation',
      (p: { variant?: string; data_url?: string }) => {
        if (!p?.variant || !p.data_url) return;
        setPetAnimations((prev) => ({ ...prev, [p.variant!]: p.data_url! }));
      },
    );
    const offBridgePetActivity = subscribe(
      'event.bridge.petActivity',
      (p: { activity?: JarvisPetActivity; label?: string }) => {
        if (!p?.activity) return;
        setPetActivity(p.activity);
        if (p.activity !== 'idle') setBridgePetMood(p.activity);
        if (petActivityTimerRef.current !== null) {
          window.clearTimeout(petActivityTimerRef.current);
        }
        // Heartbeat implicito: senza nuovi segnali la mascotte torna a riposo.
        petActivityTimerRef.current = window.setTimeout(() => {
          setPetActivity('idle');
          petActivityTimerRef.current = null;
        }, 30000);
      },
    );
    return () => {
      offRun();
      offDone();
      offTr();
      offBarge();
      offLed();
      offDiskAlarm();
      offBridgeNotification();
      offBridgeFocusPlan();
      offBridgeCleanup();
      offBridgePetProfile();
      offBridgePetAvatar();
      offBridgePetAnimation();
      offBridgePetActivity();
      if (petActivityTimerRef.current !== null) {
        window.clearTimeout(petActivityTimerRef.current);
        petActivityTimerRef.current = null;
      }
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
      const openingPanel = activeTab !== 'led';
      const next = openingPanel ? true : !ledPower;
      setActiveTab(openingPanel ? 'led' : 'bento');
      setLedPower(next);
      if (!isAuthenticated) return;
      void call<{ power?: boolean }>('iot.led.setPower', { power: next })
        .then((res) => {
          if (typeof res.result?.power === 'boolean') setLedPower(res.result.power);
        })
        .catch((err) => console.error('[DynamicNotch] iot.led.setPower fallito:', err));
    },
    [activeTab, ledPower, isAuthenticated, call],
  );

  // Auto Vinile: aggiorna automaticamente il colore LED a ogni cambio traccia/copertina anche a Notch chiuso
  const lastSyncedVinylKeyRef = useRef<string>('');
  useEffect(() => {
    if (!autoVinylSync || !isAuthenticated) {
      lastSyncedVinylKeyRef.current = '';
      return;
    }
    if (!ledPower && !ledAudioSync) return;
    if (!mediaInfo?.artworkUrl) return;
    if (vinylPalette.sourceUrl !== mediaInfo.artworkUrl) return;

    const syncKey = `${mediaInfo.artworkUrl}::${effectiveVinylHex}::${ledAudioSync ? 'sync' : 'static'}`;
    if (lastSyncedVinylKeyRef.current === syncKey) return;
    lastSyncedVinylKeyRef.current = syncKey;

    const { r, g, b } = hexToRgb(effectiveVinylHex);
    void call('iot.led.setColor', { r, g, b }).catch((err) =>
      console.error('[DynamicNotch] Auto Vinile iot.led.setColor fallito:', err),
    );
  }, [
    autoVinylSync,
    isAuthenticated,
    ledPower,
    ledAudioSync,
    mediaInfo?.artworkUrl,
    vinylPalette.sourceUrl,
    effectiveVinylHex,
    call,
  ]);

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

  // 2. Sottoscrizione permanente al poller Media centralizzato in Rust (attiva anche in background per Auto Vinile LED)
  useEffect(() => {
    if (isSimMedia) return;
    return retainMediaSubscription();
  }, [isSimMedia]);

  const handleTogglePlay = useCallback(
    async (e: React.MouseEvent) => {
      e.stopPropagation();
      await mediaPlayPause();
      await refreshMediaNow();
    },
    [refreshMediaNow],
  );

  const handleNext = useCallback(
    async (e: React.MouseEvent) => {
      e.stopPropagation();
      await mediaNextTrack();
      await refreshMediaNow();
    },
    [refreshMediaNow],
  );

  const handlePrev = useCallback(
    async (e: React.MouseEvent) => {
      e.stopPropagation();
      await mediaPreviousTrack();
      await refreshMediaNow();
    },
    [refreshMediaNow],
  );

  const hasNotch = notchMetrics.hasNotch;
  const isPlaying = mediaInfo?.state === 'playing';
  const hasTrack = Boolean(mediaInfo?.title);
  const syncedAtClientMs = useSystemMediaStore((s) => s.syncedAtClientMs);
  const notchPlayback = useInterpolatedPlayback({
    basePositionSecs: mediaInfo?.positionSecs ?? 0,
    durationSecs: mediaInfo?.durationSecs ?? 0,
    isPlaying: isPlaying && !isAnimationPaused,
    syncedAtClientMs,
    intervalMs: 250,
  });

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
  } else if (isPlaying && hasTrack && petActivity === 'idle') {
    visualState = 'media';
  } else {
    visualState = 'idle';
  }

  const hasActiveTimer = bentoTimerRunning || (timerMode === 'stopwatch' && bentoTimerSecs > 0);
  const dim = computeNotchDimensions(visualState, notchMetrics, activeTab, bentoWidgets, hasActiveTimer, calendarSize, pendingAgentApprovals.length > 0, Boolean(petProfile) || petActivity !== 'idle', activeAlert?.length ?? 0);

  // Sincronizzazione espansione e dimensioni finestra Cocoa nativa (anti-clipping modulabile)
  useEffect(() => {
    const expanded = isMediaExpanded || jarvisCard !== null || activeAlert !== null;
    if (expanded) {
      void setNotchExpanded(true, Math.ceil(dim.width + 48), Math.ceil(dim.height + 24));
    } else {
      void setNotchExpanded(false, Math.ceil(dim.width), Math.ceil(dim.height));
    }
  }, [isMediaExpanded, jarvisCard, activeAlert, dim.width, dim.height]);

  const springTransition = resolveAppleSpring(Boolean(prefersReduced), SPRING_NOTCH);

  return (
    <div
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
      className={`fixed top-0 left-1/2 -translate-x-1/2 z-50 flex items-start justify-center pointer-events-none select-none ${
        !hasNotch ? 'pt-2' : ''
      }`}
    >
      <motion.div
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
        className={`relative pointer-events-auto transition-colors duration-200 cursor-pointer ${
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
                <SubagentAvatars
                  statuses={agentStatuses}
                  paused={isAnimationPaused}
                  pendingApprovals={pendingAgentApprovals}
                  onResolveApproval={handleResolveAgentApproval}
                />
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
              style={{ paddingTop: notchMetrics.hasNotch ? notchMetrics.notchHeight : 0 }}
              className="flex items-center gap-2.5 px-4 py-1.5 w-full h-full overflow-hidden text-xs font-medium text-white/95"
            >
              <JarvisPet compact={true} mood={bridgePetMood} activity={petActivity} profile={petProfile} animations={petAnimations} className="-ml-1 shrink-0" />
              {!(petProfile?.avatar_data_url || Object.keys(petAnimations).length > 0) && getAlertIcon(activeAlert)}
              <span className="min-w-0 flex-1 tracking-tight leading-snug break-words line-clamp-3">
                {pendingAgentApprovals.length > 0
                  ? `${petProfile?.name ?? 'Jarvis'} chiede conferma: ${pendingAgentApprovals[0]?.label.replace(/^Jarvis:\s*/i, '') ?? 'azione'}`
                  : activeAlert}
              </span>
              {pendingAgentApprovals.length > 0 && (
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleResolveAgentApproval(pendingAgentApprovals[0]!.id, 'approve')}
                    className="w-6 h-6 rounded-full bg-emerald-500/25 hover:bg-emerald-500/40 text-emerald-300 border border-emerald-400/40 flex items-center justify-center text-xs font-bold transition-colors"
                    title="Approva"
                  >
                    ✓
                  </button>
                  <button
                    type="button"
                    onClick={() => handleResolveAgentApproval(pendingAgentApprovals[0]!.id, 'reject')}
                    className="w-6 h-6 rounded-full bg-rose-500/25 hover:bg-rose-500/40 text-rose-300 border border-rose-400/40 flex items-center justify-center text-xs font-bold transition-colors"
                    title="Rifiuta"
                  >
                    ✗
                  </button>
                </div>
              )}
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
                  <div className="w-6 h-6 rounded-md bg-gradient-to-tr from-[#0a84ff] to-sky-400 flex items-center justify-center shrink-0 shadow-sm">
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
                  <span className="text-[10px] text-white/65 truncate max-w-[110px] text-right">
                    {mediaInfo.artist}
                  </span>
                )}
                <div className="flex items-end gap-1 h-3.5 shrink-0 px-0.5" aria-hidden="true">
                {[
                  { id: 'b1', sy: [0.28, 1, 0.42, 0.85, 0.28], dur: 0.65 },
                  { id: 'b2', sy: [0.57, 0.28, 1, 0.42, 0.57], dur: 0.55 },
                  { id: 'b3', sy: [0.42, 1, 0.57, 0.28, 0.42], dur: 0.75 },
                  { id: 'b4', sy: [0.85, 0.42, 0.28, 1, 0.85], dur: 0.6 },
                  { id: 'b5', sy: [0.35, 0.85, 1, 0.57, 0.35], dur: 0.7 },
                ].map((bar) => (
                  <motion.span
                    key={bar.id}
                    animate={
                      isAnimationPaused
                        ? { scaleY: 0.4 }
                        : { scaleY: bar.sy }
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
                      willChange: 'transform',
                    }}
                    className="h-3.5 w-[2.5px] origin-bottom rounded-full shadow-[0_0_8px_rgba(16,185,129,0.5)]"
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
                paddingTop: hasNotch ? `${Math.max(notchMetrics.notchHeight + 8, 36)}px` : '8px',
              }}
              className="flex flex-col justify-between w-full h-full px-3.5 pb-3 gap-1"
            >
              {/* Header Tab Bar di Navigazione Rapida */}
              <div className="flex items-center justify-between w-full px-1 border-b border-white/10 pb-1 gap-2">
                <div className="flex items-center gap-1 min-w-0 overflow-x-auto no-scrollbar">
                  {enabledTabs.map((tabId) => {
                    const isActive = activeTab === tabId;
                    if (tabId === 'bento') {
                      return (
                        <button
                          key={tabId}
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setActiveTab('bento');
                          }}
                          className={`flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                            isActive ? 'bg-white/22 text-white font-bold' : 'text-white/50 hover:text-white'
                          }`}
                        >
                          <LayoutGrid size={11} />
                          <span>Bento</span>
                        </button>
                      );
                    }
                    if (tabId === 'media') {
                      return (
                        <button
                          key={tabId}
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setActiveTab('media');
                          }}
                          className={`flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                            isActive ? 'bg-white/20 text-white font-bold' : 'text-white/50 hover:text-white'
                          }`}
                        >
                          <Music size={11} />
                          <span>Musica</span>
                        </button>
                      );
                    }
                    if (tabId === 'shelf') {
                      return (
                        <button
                          key={tabId}
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setActiveTab('shelf');
                          }}
                          title="Shelf & AirDrop"
                          className={`flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                            isActive
                              ? 'bg-[#0a84ff]/30 text-[#0a84ff] font-bold border border-[#0a84ff]/40'
                              : 'text-white/50 hover:text-white'
                          }`}
                        >
                          <FolderDown size={11} />
                          <span>Shelf</span>
                        </button>
                      );
                    }
                    if (tabId === 'timer') {
                      return (
                        <button
                          key={tabId}
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setActiveTab('timer');
                          }}
                          className={`flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                            isActive
                              ? 'bg-amber-500/30 text-amber-300 font-bold border border-amber-500/40'
                              : 'text-white/50 hover:text-white'
                          }`}
                        >
                          <Clock size={11} />
                          <span>Timer</span>
                        </button>
                      );
                    }
                    if (tabId === 'teleprompter') {
                      return (
                        <button
                          key={tabId}
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setActiveTab('teleprompter');
                          }}
                          className={`flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                            isActive
                              ? 'bg-emerald-500/30 text-emerald-200 font-bold border border-emerald-400/40'
                              : 'text-white/50 hover:text-white'
                          }`}
                        >
                          <AlignLeft size={11} />
                          <span>Prompt</span>
                        </button>
                      );
                    }
                    return (
                      <button
                        key={tabId}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setActiveTab('colors');
                        }}
                        className={`flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                          isActive
                            ? 'bg-[#0a84ff]/30 text-sky-200 font-bold border border-[#0a84ff]/40'
                            : 'text-white/50 hover:text-white'
                        }`}
                      >
                        <Pipette size={11} />
                        <span>Colors</span>
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setActiveTab('ross');
                    }}
                    title={`Assistente ${petProfile?.name ?? 'Ross'}`}
                    className={`flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      activeTab === 'ross'
                        ? 'bg-emerald-500/25 text-emerald-200 border-emerald-400/50'
                        : 'bg-white/[0.06] text-white/65 border-white/10 hover:text-white'
                    }`}
                  >
                    <span>{petProfile?.name ?? 'Ross'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleToggleLedPower}
                    aria-pressed={ledPower}
                    title="Accendi/Spegni LED Stanza (Bojia BLE)"
                    className={`flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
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
                    onClick={(e) => {
                      e.stopPropagation();
                      setActiveTab((prev) => (prev === 'settings' ? 'bento' : 'settings'));
                    }}
                    className={`p-1 rounded-full transition-colors shrink-0 cursor-pointer ${
                      activeTab === 'settings'
                        ? 'bg-white/20 text-white'
                        : 'text-white/50 hover:text-white hover:bg-white/10'
                    }`}
                    title="Configura Widget e App del Notch"
                  >
                    <Settings size={12} />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setIsMediaExpanded(false);
                    }}
                    className="p-1 rounded-full text-white/50 hover:text-white hover:bg-white/10 transition-colors shrink-0 cursor-pointer"
                    title="Comprimi Notch"
                  >
                    <X size={12} />
                  </button>
                </div>
              </div>

              {/* Contenuto Tab */}
              {activeTab === 'bento' && notchMode === 'live_activity' ? (
                (() => {
                  const displayName = petProfile?.name || 'Ross';
                  const hasRossPriority = petActivity !== 'idle';
                  const hasTimerActive = bentoTimerRunning;
                  const hasMusicActive = Boolean(isPlaying || mediaInfo?.title);
                  const timerText = `${Math.floor(bentoTimerSecs / 60).toString().padStart(2, '0')}:${(bentoTimerSecs % 60).toString().padStart(2, '0')}`;
                  const nowTime = new Date().toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
                  const city =
                    weatherReport.cityName.split(',')[0]?.trim() ||
                    theme.wallpaper?.weatherCity?.split(',')[0] ||
                    msg.defaultCity;

                  if (hasRossPriority) {
                    return (
                      <div className="apple-glass-medium flex items-center justify-between gap-3 w-full flex-1 min-h-0 p-3 mt-1">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-11 h-11 rounded-full overflow-hidden bg-white/10 shrink-0 flex items-center justify-center border border-white/15">
                            <JarvisPet
                              compact={false}
                              mood={bridgePetMood}
                              activity={petActivity}
                              profile={petProfile}
                              animations={petAnimations}
                            />
                          </div>
                          <div className="min-w-0">
                            <p className="text-[12.5px] font-semibold text-[var(--ink-primary)] truncate">
                              {displayName} · In attività
                            </p>
                            <p className="text-[11px] text-[var(--ink-secondary)] truncate">
                              {petActivity === 'thinking'
                                ? 'Sta elaborando...'
                                : petActivity === 'typing'
                                  ? 'Sta scrivendo...'
                                  : petActivity === 'grooving'
                                    ? 'Ascolta con te'
                                    : 'Pronta'}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setActiveTab('ross');
                          }}
                          className="apple-glass-pill px-3 py-1.5 text-[11px] font-semibold cursor-pointer shrink-0"
                        >
                          Apri {displayName}
                        </button>
                      </div>
                    );
                  }

                  if (hasTimerActive) {
                    return (
                      <div className="apple-glass-medium flex items-center justify-between gap-3 w-full flex-1 min-h-0 p-3 mt-1">
                        <div
                          onClick={(e) => {
                            e.stopPropagation();
                            setActiveTab('timer');
                          }}
                          className="flex flex-col cursor-pointer min-w-0"
                          title="Apri Timer"
                        >
                          <span className="text-[10.5px] font-medium text-[var(--ink-secondary)]">
                            {timerMode === 'stopwatch' ? 'Cronometro attivo' : 'Timer Focus attivo'}
                          </span>
                          <span className="text-[24px] font-bold text-[#ff9f0a] ios27-tabular leading-tight">
                            {timerText}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {isPlaying && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setActiveTab('media');
                              }}
                              className="apple-glass-pill px-2.5 py-1 text-[10.5px] font-medium text-emerald-300 border-emerald-400/30 cursor-pointer flex items-center gap-1"
                              title="Passa al lettore musicale"
                            >
                              <Music size={11} />
                              <span>Musica in corso</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setBentoTimerRunning((prev) => !prev);
                            }}
                            className="apple-glass-pill px-3 py-1.5 text-[11px] font-semibold cursor-pointer"
                          >
                            {bentoTimerRunning ? 'Pausa' : 'Riprendi'}
                          </button>
                        </div>
                      </div>
                    );
                  }

                  if (hasMusicActive) {
                    return (
                      <div className="apple-glass-medium flex items-center justify-between gap-3 w-full flex-1 min-h-0 p-3 mt-1">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-11 h-11 rounded-[12px] overflow-hidden bg-white/10 shrink-0 flex items-center justify-center">
                            {mediaInfo?.artworkUrl ? (
                              <img src={mediaInfo.artworkUrl} alt={mediaInfo.title} className="w-full h-full object-cover" />
                            ) : (
                              <Music size={16} className="text-white/75" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="text-[12.5px] font-semibold text-[var(--ink-primary)] truncate">
                              {mediaInfo?.title || msg.noTrack}
                            </p>
                            <p className="text-[10.5px] text-[var(--ink-secondary)] truncate">
                              {mediaInfo?.artist || msg.noPlayer}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button type="button" onClick={handlePrev} className="apple-glass-pill p-1.5 cursor-pointer" title="Indietro">
                            <SkipBack size={12} fill="currentColor" />
                          </button>
                          <button type="button" onClick={handleTogglePlay} className="apple-glass-pill p-2 cursor-pointer" title={isPlaying ? 'Pausa' : 'Riproduci'}>
                            {isPlaying ? <Pause size={13} fill="currentColor" /> : <Play size={13} fill="currentColor" />}
                          </button>
                          <button type="button" onClick={handleNext} className="apple-glass-pill p-1.5 cursor-pointer" title="Avanti">
                            <SkipForward size={12} fill="currentColor" />
                          </button>
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div className="apple-glass-medium flex items-center justify-between gap-3 w-full flex-1 min-h-0 p-3 mt-1">
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="text-[20px] font-bold text-[var(--ink-primary)] ios27-tabular leading-none">
                          {nowTime}
                        </span>
                        <div className="flex items-center gap-1.5 text-[11.5px] text-[var(--ink-secondary)] truncate">
                          {renderWeatherIcon(weatherReport.current.weatherIcon)}
                          <span className="ios27-tabular font-semibold text-[var(--ink-primary)]">
                            {Math.round(weatherReport.current.temperature)}°
                          </span>
                          <span className="truncate">{city}</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setBentoTimerRunning(true);
                          }}
                          className="apple-glass-pill px-2.5 py-1 text-[11px] font-semibold cursor-pointer"
                        >
                          Avvia Focus
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setActiveTab('shelf');
                          }}
                          className="apple-glass-pill px-2.5 py-1 text-[11px] font-medium cursor-pointer"
                        >
                          Apri Shelf
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setActiveTab('ross');
                          }}
                          className="apple-glass-pill px-2.5 py-1 text-[11px] font-medium cursor-pointer"
                        >
                          Chiedi a {displayName}
                        </button>
                      </div>
                    </div>
                  );
                })()
              ) : activeTab === 'bento' ? (
                /* 5-Card LaunchMe Horizontal Bento Notch Strip */
                (() => {
                  const now = new Date();
                  const mins = Math.floor(bentoTimerSecs / 60).toString().padStart(2, '0');
                  const secs = (bentoTimerSecs % 60).toString().padStart(2, '0');
                  const posPct = Math.min(100, Math.round(notchPlayback.progress * 1000) / 10);
                  const city =
                    weatherReport.cityName.split(',')[0]?.trim() ||
                    theme.wallpaper?.weatherCity?.split(',')[0] ||
                    msg.defaultCity;
                  const poolApps = (apps.length > 0 ? apps : MOCK_APPS).filter((a) => !a.isHidden);
                  const appMap = new Map(poolApps.map((a) => [a.id, a]));
                  const configuredApps = quickAppIds
                    .map((id) => appMap.get(id))
                    .filter((a): a is (typeof poolApps)[number] => Boolean(a));
                  const quickApps =
                    configuredApps.length > 0 ? configuredApps.slice(0, 6) : poolApps.slice(0, 6);
                  const gridTemplateColumns = bentoWidgets
                    .map((id) => {
                      if (id === 'weather') return 'minmax(148px, 1fr)';
                      if (id === 'music') return 'minmax(150px, 184px)';
                      if (id === 'ross') return 'minmax(126px, 146px)';
                      if (id === 'calendar') {
                        return calendarSize === '2x1' ? 'minmax(140px, 156px)' : 'minmax(68px, 78px)';
                      }
                      return `minmax(${Math.round(BENTO_WIDGET_WIDTHS[id] * 0.85)}px, ${BENTO_WIDGET_WIDTHS[id]}px)`;
                    })
                    .join(' ');

                  return (
                    <div
                      className="grid gap-1.5 sm:gap-2 w-full flex-1 min-h-0 items-stretch pt-0.5"
                      style={{ gridTemplateColumns }}
                    >
                      {/* 1. Timer Card (V2: Click-to-Expand Precision Timer con Progress Bar Continua) */}
                      {bentoWidgets.includes('timer') && (
                      <div
                        style={{ order: bentoWidgets.indexOf('timer') }}
                        onClick={(e) => {
                          e.stopPropagation();
                          setActiveTab('timer');
                        }}
                        title="Apri controlli Timer & Cronometro"
                        className="relative flex flex-col items-center justify-between overflow-hidden rounded-2xl bg-[#14110b]/95 border border-amber-500/25 hover:border-amber-400/45 p-2.5 transition-colors cursor-pointer"
                      >
                        <span className="text-[10.5px] font-semibold text-amber-200/85 tracking-wide">
                          {timerMode === 'stopwatch' ? 'Crono' : 'Timer'}
                        </span>
                        <span className="text-xl font-bold text-amber-400 tabular-nums tracking-tight leading-none">
                          {bentoTimerSecs >= 3600
                            ? `${Math.floor(bentoTimerSecs / 3600)}:${Math.floor((bentoTimerSecs % 3600) / 60).toString().padStart(2, '0')}:${secs}`
                            : `${mins}:${secs}`}
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setBentoTimerRunning((prev) => !prev);
                            }}
                            className="w-6 h-6 rounded-full bg-amber-500/25 border border-amber-400/50 text-amber-300 flex items-center justify-center hover:bg-amber-500/40 active:scale-90 transition-all cursor-pointer"
                            title={bentoTimerRunning ? 'Pausa' : 'Avvia'}
                          >
                            {bentoTimerRunning ? <Pause size={11} fill="currentColor" /> : <Play size={11} fill="currentColor" />}
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleTimerReset();
                            }}
                            className="w-6 h-6 rounded-full bg-white/10 text-white/65 hover:text-white flex items-center justify-center active:scale-90 transition-all cursor-pointer"
                            title="Azzera"
                          >
                            <RotateCcw size={10} />
                          </button>
                        </div>
                      </div>
                      )}

                      {/* 2. Full-Bleed Music Card */}
                      {bentoWidgets.includes('music') && (
                      <div
                        style={{ order: bentoWidgets.indexOf('music') }}
                        onClick={(e) => {
                          e.stopPropagation();
                          setActiveTab('media');
                        }}
                        title="Apri lettore Musica"
                        className="apple-glass-medium relative flex flex-col justify-between p-2.5 overflow-hidden cursor-pointer"
                      >
                        {mediaInfo?.artworkUrl && (
                          <AnimatedCover
                            staticUrl={mediaInfo.artworkUrl}
                            animatedUrl={notchAnimatedArtworkUrl}
                            alt={mediaInfo.title}
                            active={isMediaExpanded && activeTab === 'bento'}
                            isPlaying={mediaInfo.state === 'playing'}
                            className="absolute inset-0 w-full h-full overflow-hidden opacity-80"
                            imgClassName="w-full h-full object-cover"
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
                            <span>{notchPlayback.elapsedText}</span>
                            <div className="flex items-center gap-3">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handlePrev(e);
                                }}
                                className="text-white/85 hover:text-white cursor-pointer"
                                title="Previous"
                              >
                                <SkipBack size={11} fill="currentColor" />
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleTogglePlay(e);
                                }}
                                className="text-white hover:scale-110 transition-transform cursor-pointer"
                                title={isPlaying ? 'Pause' : 'Play'}
                              >
                                {isPlaying ? <Pause size={12} fill="currentColor" /> : <Play size={12} fill="currentColor" />}
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleNext(e);
                                }}
                                className="text-white/85 hover:text-white cursor-pointer"
                                title="Next"
                              >
                                <SkipForward size={11} fill="currentColor" />
                              </button>
                            </div>
                            <span>{notchPlayback.remainingText}</span>
                          </div>
                        </div>
                      </div>
                      )}

                      {/* 3. Ross Card (Centrale: Avatar animato + Stato + Prossimo impegno o Chiedi a Ross) */}
                      {bentoWidgets.includes('ross') && (
                      <button
                        type="button"
                        style={{ order: bentoWidgets.indexOf('ross') }}
                        onClick={(e) => {
                          e.stopPropagation();
                          setActiveTab('ross');
                        }}
                        title={`Apri ${petProfile?.name || 'Ross'}`}
                        className="relative flex flex-col justify-between p-2 rounded-2xl bg-[#121116]/95 border border-white/12 hover:border-white/25 transition-colors cursor-pointer text-left overflow-hidden"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <div className="w-10 h-10 rounded-full bg-white/[0.06] border border-white/12 flex items-center justify-center shrink-0 overflow-hidden">
                            <JarvisPet
                              compact={true}
                              mood={bridgePetMood}
                              activity={petActivity}
                              profile={petProfile}
                              animations={petAnimations}
                            />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-[11.5px] font-bold text-white truncate leading-tight">
                              {petProfile?.name || 'Ross'}
                            </p>
                            <p className="text-[9.5px] font-medium text-emerald-300/90 truncate leading-tight">
                              {petActivity === 'focus'
                                ? 'Concentrata'
                                : petActivity === 'typing'
                                  ? 'Scrive'
                                  : petActivity === 'grooving'
                                    ? 'Balla'
                                    : petActivity === 'curious'
                                      ? 'Pensa'
                                      : petActivity === 'alert'
                                        ? 'Avviso'
                                        : petActivity === 'sleepy'
                                          ? 'A riposo'
                                          : 'Pronta'}
                            </p>
                          </div>
                        </div>
                        <div className="mt-1 pt-1 border-t border-white/8 min-w-0">
                          {nextUniEvent ? (
                            <>
                              <p className="text-[8px] uppercase tracking-wider text-white/45 leading-none mb-0.5">
                                Prossimo
                              </p>
                              <p className="text-[9.5px] font-medium text-white/85 line-clamp-2 leading-tight">
                                {nextUniEvent.title || nextUniEvent.course}
                              </p>
                            </>
                          ) : (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-white/[0.08] border border-white/10 text-[9.5px] font-medium text-white/85">
                              Chiedi a {petProfile?.name || 'Ross'}
                            </span>
                          )}
                        </div>
                      </button>
                      )}

                      {/* 3b. Quick Apps Grid (3x2, opzionale/configurabile) */}
                      {bentoWidgets.includes('apps') && (
                      <div
                        style={{ order: bentoWidgets.indexOf('apps') }}
                        className="grid grid-cols-3 grid-rows-2 gap-1 p-1.5 rounded-2xl bg-white/[0.06] border border-white/10 place-items-center"
                      >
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
                            <AppIcon
                              id={app.id}
                              name={app.name}
                              iconCachePath={app.iconCachePath}
                              customIconPath={'customIconPath' in app ? app.customIconPath : undefined}
                              removeIconBg={'removeIconBg' in app ? app.removeIconBg : undefined}
                              sizePx={26}
                              iconAppearance={theme.iconAppearance}
                              glassTintColorHex={theme.glassTintColorHex}
                            />
                          </button>
                        ))}
                      </div>
                      )}

                      {/* 4. Apple Calendar Card (1x1 compatto o 2x1 con prossimo impegno UniBa) */}
                      {bentoWidgets.includes('calendar') && (
                      <button
                        type="button"
                        style={{ order: bentoWidgets.indexOf('calendar') }}
                        onClick={(e) => {
                          e.stopPropagation();
                          void launchApp('/System/Applications/Calendar.app');
                        }}
                        title="Apri Calendario Apple"
                        className="group flex flex-col overflow-hidden rounded-2xl bg-[#1c1c1e]/90 border border-white/15 hover:border-white/30 transition-all cursor-pointer text-left h-full"
                      >
                        {/* Fascia superiore rossa Apple Calendar */}
                        <div className="flex items-center justify-between px-2 py-0.5 bg-[#FF3B30] text-white w-full shrink-0">
                          <span className="text-[9px] font-extrabold uppercase tracking-wider">
                            {formatShortWeekday(now, lang)}
                          </span>
                          <span className="text-[9px] font-bold uppercase opacity-90">
                            {formatShortMonth(now, lang)}
                          </span>
                        </div>

                        {calendarSize === '2x1' ? (
                          <div className="flex items-center gap-2 px-2 py-1.5 flex-1 min-w-0">
                            <span className="text-[26px] font-black text-white leading-none tabular-nums shrink-0">
                              {now.getDate()}
                            </span>
                            <div className="flex flex-col min-w-0 border-l border-white/12 pl-2">
                              {nextUniEvent ? (
                                <>
                                  <span className="text-[9.5px] font-bold text-rose-300 truncate">
                                    {nextUniEvent.dayLabel} · {nextUniEvent.timeSlot.split('-')[0]?.trim()}
                                  </span>
                                  <span className="text-[10px] font-semibold text-white/90 truncate leading-tight">
                                    {nextUniEvent.course}
                                  </span>
                                  <span className="text-[8.5px] text-white/60 line-clamp-2 leading-tight">
                                    {nextUniEvent.title}
                                  </span>
                                </>
                              ) : (
                                <span className="text-[10px] text-white/60 leading-tight">Nessun impegno</span>
                              )}
                            </div>
                          </div>
                        ) : (
                          <div className="flex items-center justify-center flex-1 w-full">
                            <span className="text-3xl font-black text-white leading-none tabular-nums">
                              {now.getDate()}
                            </span>
                          </div>
                        )}
                      </button>
                      )}

                      {/* 5. Editorial Weather Card (V2: Time-of-Day Dynamic Weather Gradients) */}
                      {bentoWidgets.includes('weather') && (
                      <div
                        style={{
                          order: bentoWidgets.indexOf('weather'),
                          background:
                            v2Enabled && v2Notch
                              ? now.getHours() >= 6 && now.getHours() < 11
                                ? 'linear-gradient(135deg, rgba(251,191,36,0.22), rgba(56,189,248,0.16))'
                                : now.getHours() >= 11 && now.getHours() < 17
                                  ? 'linear-gradient(135deg, rgba(56,189,248,0.24), rgba(14,165,233,0.12))'
                                  : now.getHours() >= 17 && now.getHours() < 21
                                    ? 'linear-gradient(135deg, rgba(249,115,22,0.25), rgba(168,85,247,0.18))'
                                    : 'linear-gradient(135deg, rgba(30,58,138,0.32), rgba(15,23,42,0.65))'
                              : undefined,
                        }}
                        className="flex flex-col justify-between p-2.5 rounded-2xl bg-white/[0.06] border border-white/15 min-w-0"
                      >
                        <div className="flex flex-col gap-0.5 min-w-0">
                          <div className="flex items-center justify-between gap-1.5 min-w-0">
                            <div className="flex items-baseline gap-1 text-[13px] font-bold leading-snug tracking-tight min-w-0 truncate">
                              <span className="text-white tabular-nums shrink-0">
                                {Math.round(weatherReport.current.temperature)}°
                              </span>
                              <span className="text-white/40 shrink-0">·</span>
                              <span className="text-white truncate">{city}</span>
                            </div>
                            {renderWeatherIcon(weatherReport.current.weatherIcon)}
                          </div>
                          <span className="text-[10.5px] text-white/60 font-medium tabular-nums truncate">
                            {msg.feels} {Math.round(weatherReport.current.apparentTemperature)}°
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-[10px] text-white/65 gap-2">
                          <span className="truncate">{weatherReport.current.weatherDescription}</span>
                          <span className="text-amber-300 font-semibold tabular-nums shrink-0">
                            {Math.round(weatherReport.current.high)}° / {Math.round(weatherReport.current.low)}°
                          </span>
                        </div>
                      </div>
                      )}
                    </div>
                  );
                })()
              ) : activeTab === 'shelf' ? (
                <div className="flex-1 w-full flex items-center">
                  <PocketShelf className="w-full h-full" />
                </div>
              ) : activeTab === 'timer' ? (
                <div className="flex-1 w-full flex items-center">
                  <PrecisionTimer
                    mode={timerMode}
                    onModeChange={handleTimerModeChange}
                    durationMinutes={timerDurationMins}
                    seconds={bentoTimerSecs}
                    isRunning={bentoTimerRunning}
                    onToggleRun={() => setBentoTimerRunning((prev) => !prev)}
                    onReset={handleTimerReset}
                    onSetMinutes={handleTimerSetMinutes}
                    className="w-full h-full"
                  />
                </div>
              ) : activeTab === 'colors' ? (
                <div className="flex-1 w-full flex items-center">
                  <ColorSamplingHub className="w-full h-full" />
                </div>
              ) : activeTab === 'teleprompter' ? (
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="flex-1 w-full min-h-0 flex flex-col justify-between gap-1.5 pt-0.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setTeleprompterPlaying((p) => !p)}
                        className="flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/25 hover:bg-emerald-500/35 border border-emerald-400/40 text-[10px] font-bold text-emerald-200 cursor-pointer"
                      >
                        {teleprompterPlaying ? <Pause size={10} /> : <Play size={10} />}
                        <span>{teleprompterPlaying ? 'Pausa' : 'Scorri'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setTeleprompterPlaying(false);
                          setTeleprompterOffset(0);
                        }}
                        className="p-1 rounded-full bg-white/10 hover:bg-white/20 text-white/75 cursor-pointer"
                        title="Riporta all'inizio"
                      >
                        <RotateCcw size={10} />
                      </button>
                      {([0.75, 1, 1.5, 2] as const).map((spd) => (
                        <button
                          key={spd}
                          type="button"
                          onClick={() => setTeleprompterSpeed(spd)}
                          className={`px-1.5 py-0.5 rounded-full text-[9px] font-mono tabular-nums cursor-pointer ${
                            teleprompterSpeed === spd
                              ? 'bg-white text-black font-bold'
                              : 'bg-white/10 text-white/65 hover:text-white'
                          }`}
                        >
                          {spd}x
                        </button>
                      ))}
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard
                            ?.readText()
                            .then((clip) => {
                              if (clip && clip.trim()) {
                                setTeleprompterText(clip.trim());
                                setTeleprompterOffset(0);
                                try {
                                  localStorage.setItem('jlauncheros_teleprompter_text', clip.trim());
                                } catch {
                                  // ignore
                                }
                              }
                            })
                            .catch(() => {});
                        }}
                        className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/10 hover:bg-white/20 text-[9.5px] font-semibold text-white/85 cursor-pointer"
                        title="Incolla testo dagli appunti"
                      >
                        <ClipboardPaste size={10} />
                        <span>Incolla</span>
                      </button>
                    </div>
                  </div>
                  <div className="relative flex-1 min-h-0 overflow-hidden rounded-xl bg-black/45 border border-white/10 px-3 py-1.5">
                    {teleprompterPlaying ? (
                      <div
                        style={{
                          transform: `translate3d(0, -${teleprompterOffset}px, 0)`,
                          willChange: 'transform',
                        }}
                        className="text-[12.5px] leading-relaxed font-medium text-white/95 whitespace-pre-wrap"
                      >
                        {teleprompterText}
                      </div>
                    ) : (
                      <textarea
                        value={teleprompterText}
                        onChange={(e) => {
                          const val = e.target.value;
                          setTeleprompterText(val);
                          try {
                            localStorage.setItem('jlauncheros_teleprompter_text', val);
                          } catch {
                            // ignore
                          }
                        }}
                        onKeyDown={(e) => e.stopPropagation()}
                        placeholder="Scrivi o incolla qui il testo del teleprompter / snippet rapido..."
                        className="w-full h-full resize-none bg-transparent text-[11.5px] leading-snug text-white/90 focus:outline-none [scrollbar-width:none]"
                      />
                    )}
                  </div>
                </div>
              ) : activeTab === 'ross' ? (
                <div className="flex-1 w-full min-h-0 flex flex-col justify-between gap-2 px-2 py-1">
                  {/* Alto: Avatar Ross grande + nome dinamico + stato italiano + Ascolto locale secondario */}
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="shrink-0 flex items-center justify-center rounded-2xl bg-white/[0.06] border border-white/10 p-2 scale-110 origin-left">
                        <JarvisPet
                          compact={false}
                          mood={bridgePetMood}
                          activity={petActivity}
                          profile={petProfile}
                          animations={petAnimations}
                        />
                      </div>
                      <div className="flex flex-col min-w-0 pl-1">
                        <div className="flex items-center gap-2">
                          <span className="text-[13.5px] font-bold text-white truncate">
                            {petProfile?.name ?? 'Ross'}
                          </span>
                          <span className="px-1.5 py-0.5 rounded-full text-[9px] font-semibold bg-emerald-500/20 text-emerald-200 border border-emerald-400/30">
                            Muse
                          </span>
                        </div>
                        <span className="text-[10.5px] text-white/65 truncate">
                          {({
                            idle: 'Pronta',
                            grooving: 'Pronta · balla',
                            typing: 'Pronta · scrive',
                            thinking: 'Pronta · pensa',
                            focus: 'Pronta · concentrata',
                          } as Record<string, string>)[petActivity] ?? 'Pronta'}
                        </span>
                      </div>
                    </div>
                    <div className="flex flex-col items-end gap-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          const next = !wakeWordEnabled;
                          setWakeWordEnabled(next);
                          if (next) {
                            void speakJarvis('Ascolto locale attivo.', { forceVip: true });
                          }
                        }}
                        title="Attiva/disattiva ascolto vocale sul nodo locale ASUS/JARVIS"
                        className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-semibold border transition-colors cursor-pointer ${
                          wakeWordEnabled
                            ? 'bg-emerald-500/25 text-emerald-200 border-emerald-400/50'
                            : 'bg-white/[0.06] text-white/65 border-white/10 hover:text-white'
                        }`}
                      >
                        <span>Ascolto locale: {wakeWordEnabled ? 'Attivo' : 'Spento'}</span>
                      </button>
                      <span className="text-[9px] text-white/40 text-right">
                        Nodo locale ASUS/JARVIS
                      </span>
                    </div>
                  </div>

                  {/* Briefing rapido tre righe */}
                  <div className="grid grid-cols-3 gap-2">
                    <div className="rounded-xl bg-white/[0.04] border border-white/8 px-2.5 py-1.5 min-w-0">
                      <div className="text-[9px] font-semibold uppercase tracking-wide text-white/45">
                        Impegno oggi
                      </div>
                      <div className="text-[10.5px] text-white/90 truncate mt-0.5">
                        {nextUniEvent
                          ? `${nextUniEvent.course} · ${nextUniEvent.timeSlot.split('-')[0]?.trim()}`
                          : 'Nessun impegno oggi'}
                      </div>
                    </div>
                    <div className="rounded-xl bg-white/[0.04] border border-white/8 px-2.5 py-1.5 min-w-0">
                      <div className="text-[9px] font-semibold uppercase tracking-wide text-white/45">
                        Scadenza UniHub
                      </div>
                      <div className="text-[10.5px] text-white/90 truncate mt-0.5">
                        {unihubDeadlineLabel ?? 'Nessuna scadenza UniHub'}
                      </div>
                    </div>
                    <div className="rounded-xl bg-white/[0.04] border border-white/8 px-2.5 py-1.5 min-w-0">
                      <div className="text-[9px] font-semibold uppercase tracking-wide text-white/45">
                        Email / WhatsApp
                      </div>
                      <div className="text-[10.5px] text-white/60 truncate mt-0.5">
                        Collega email/WhatsApp
                      </div>
                    </div>
                  </div>

                  {/* Azioni rapide + stato collegamento / conferme */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <button
                        type="button"
                        disabled={rossPendingType !== null}
                        onClick={(e) => {
                          e.stopPropagation();
                          void sendRossRequest('ross.ask', 'Richiesta rapida dal notch');
                        }}
                        className="px-2.5 py-1 rounded-full text-[10px] font-semibold bg-white/[0.08] hover:bg-white/[0.15] disabled:opacity-45 disabled:cursor-not-allowed text-white border border-white/12 transition-colors cursor-pointer"
                      >
                        Chiedi a Ross
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setBentoTimerRunning((prev) => !prev);
                        }}
                        className={`px-2.5 py-1 rounded-full text-[10px] font-semibold border transition-colors cursor-pointer ${
                          bentoTimerRunning
                            ? 'bg-amber-500/25 text-amber-200 border-amber-400/45'
                            : 'bg-white/[0.08] hover:bg-white/[0.15] text-white border-white/12'
                        }`}
                      >
                        {bentoTimerRunning ? 'Pausa Focus' : 'Focus studio'}
                      </button>
                      <button
                        type="button"
                        disabled={rossPendingType !== null}
                        onClick={(e) => {
                          e.stopPropagation();
                          void sendRossRequest('ross.briefing.request');
                        }}
                        className="px-2.5 py-1 rounded-full text-[10px] font-semibold bg-white/[0.08] hover:bg-white/[0.15] disabled:opacity-45 disabled:cursor-not-allowed text-white border border-white/12 transition-colors cursor-pointer"
                      >
                        Briefing
                      </button>
                      <button
                        type="button"
                        disabled={rossPendingType !== null}
                        onClick={(e) => {
                          e.stopPropagation();
                          void sendRossRequest('ross.reminder.create', 'Promemoria dal notch');
                        }}
                        className="px-2.5 py-1 rounded-full text-[10px] font-semibold bg-white/[0.08] hover:bg-white/[0.15] disabled:opacity-45 disabled:cursor-not-allowed text-white border border-white/12 transition-colors cursor-pointer"
                      >
                        Promemoria
                      </button>
                    </div>
                    <span className="text-[9.5px] text-emerald-300/80 shrink-0">
                      {rossActionFeedback ?? 'Collegata · aggiornata ora'}
                    </span>
                  </div>

                  {/* Basso solo se presenti: conferme in attesa */}
                  {pendingAgentApprovals.length > 0 && (
                    <div className="flex items-center justify-between gap-2 rounded-xl bg-amber-500/12 border border-amber-400/30 px-2.5 py-1">
                      <span className="text-[10px] text-amber-100 truncate">
                        {pendingAgentApprovals[0]?.label.replace(/^Jarvis:\s*/i, '') ?? 'Conferma richiesta'}
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleResolveAgentApproval(pendingAgentApprovals[0]!.id, 'approve');
                          }}
                          className="px-2 py-0.5 rounded-full text-[9.5px] font-semibold bg-emerald-500/30 text-emerald-100 border border-emerald-400/40 cursor-pointer"
                        >
                          Approva
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleResolveAgentApproval(pendingAgentApprovals[0]!.id, 'reject');
                          }}
                          className="px-2 py-0.5 rounded-full text-[9.5px] font-semibold bg-rose-500/25 text-rose-100 border border-rose-400/40 cursor-pointer"
                        >
                          Rifiuta
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ) : activeTab === 'led' ? (
                <div className="flex-1 w-full min-h-0 flex items-stretch">
                  <LedControlPanel
                    ledPower={ledPower}
                    onChangeLedPower={setLedPower}
                    ledAudioSync={ledAudioSync}
                    onChangeLedAudioSync={setLedAudioSync}
                    autoVinylSync={autoVinylSync}
                    onChangeAutoVinylSync={handleChangeAutoVinylSync}
                    effectiveVinylHex={effectiveVinylHex}
                    onClose={() => setActiveTab('bento')}
                  />
                </div>
              ) : activeTab === 'settings' ? (
                <div className="flex-1 w-full min-h-0 flex items-stretch">
                  <NotchConfigPanel
                    allApps={apps.length > 0 ? apps : MOCK_APPS}
                    selectedAppIds={
                      quickAppIds.length > 0
                        ? quickAppIds
                        : (apps.length > 0 ? apps : MOCK_APPS)
                            .filter((a) => !a.isHidden)
                            .slice(0, 6)
                            .map((a) => a.id)
                    }
                    onChangeSelectedApps={handleChangeQuickApps}
                    enabledTabs={enabledTabs}
                    onChangeEnabledTabs={handleChangeEnabledTabs}
                    bentoWidgets={bentoWidgets}
                    onChangeBentoWidgets={handleChangeBentoWidgets}
                    calendarSize={calendarSize}
                    onChangeCalendarSize={handleChangeCalendarSize}
                    iconAppearance={theme.iconAppearance}
                    glassTintColorHex={theme.glassTintColorHex}
                    onClose={() => setActiveTab('bento')}
                  />
                </div>
              ) : (
                /* Tab Media Player Arricchita (Scrubber + Profili Audio + Volume + Vinyl Studio) */
                (() => {
                  const durSecs = Math.max(mediaInfo?.durationSecs ?? 0, 1);
                  const posSecs = Math.min(durSecs, notchPlayback.positionSecs);
                  const pct = Math.min(100, Math.max(0, notchPlayback.progress * 100));
                  const fmt = (s: number) =>
                    `${Math.floor(s / 60)}:${Math.floor(s % 60).toString().padStart(2, '0')}`;
                  const profiles = [
                    { id: 'studio', label: 'Studio' },
                    { id: 'cinema', label: 'Cinema' },
                    { id: 'club', label: 'Club' },
                    { id: 'cuffie', label: 'Cuffie' },
                  ] as const;

                  return (
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="flex flex-col justify-between flex-1 w-full gap-1.5 pt-1"
                    >
                      {/* Riga 1: Copertina, Titolo/Artista, Badge Player e Link Vinyl Studio */}
                      <div className="flex items-center justify-between w-full gap-3">
                        <div className="flex items-center gap-2.5 min-w-0 flex-1">
                          {mediaInfo?.artworkUrl ? (
                            <AnimatedCover
                              staticUrl={mediaInfo.artworkUrl}
                              animatedUrl={notchAnimatedArtworkUrl}
                              alt={mediaInfo.title}
                              active={isMediaExpanded && activeTab === 'media'}
                              isPlaying={mediaInfo.state === 'playing'}
                              className="w-10 h-10 rounded-xl overflow-hidden border border-white/20 shrink-0 shadow-md"
                              imgClassName="w-full h-full object-cover"
                            />
                          ) : (
                            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-[#0a84ff] to-sky-400 flex items-center justify-center shrink-0 shadow-md">
                              <Music size={17} className="text-white" />
                            </div>
                          )}
                          <div className="flex flex-col min-w-0">
                            <span className="text-xs font-bold text-white truncate leading-tight">
                              {mediaInfo?.title || 'Nessuna riproduzione'}
                            </span>
                            <span className="text-[10.5px] text-white/60 truncate leading-tight">
                              {mediaInfo?.artist || 'LaunchMe Audio Engine'}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="text-[9.5px] font-mono uppercase tracking-wider px-2 py-0.5 rounded-full bg-white/10 text-white/70 border border-white/15">
                            {mediaInfo?.player || 'idle'}
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setIsMediaExpanded(false);
                              void openVinylStudio();
                            }}
                            className="flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/40 text-amber-200 text-[10px] font-semibold cursor-pointer transition-colors"
                            title="Apri Vinyl Turntable Studio 3D"
                          >
                            <Disc3 size={11} />
                            <span>Vinyl Studio</span>
                          </button>
                        </div>
                      </div>

                      {/* Riga 2: Barra Scrubber Interattiva */}
                      <div className="flex items-center gap-2 w-full">
                        <span className="text-[9.5px] text-white/60 font-mono tabular-nums w-8 text-right">
                          {fmt(posSecs)}
                        </span>
                        <div
                          onClick={(e) => {
                            e.stopPropagation();
                            const rect = e.currentTarget.getBoundingClientRect();
                            const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                            const targetSecs = ratio * durSecs;
                            if (mediaInfo) {
                              useSystemMediaStore.getState().setMediaInfo({ ...mediaInfo, positionSecs: targetSecs });
                            }
                            void mediaSeek(targetSecs);
                          }}
                          className="relative flex-1 h-2 rounded-full bg-white/15 cursor-pointer group flex items-center"
                          title="Clicca per spostarti nel brano"
                        >
                          <div
                            className="h-1.5 rounded-full bg-gradient-to-r from-sky-400 to-white transition-all duration-150"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <span className="text-[9.5px] text-white/60 font-mono tabular-nums w-8">
                          {fmt(durSecs)}
                        </span>
                      </div>

                      {/* Riga 3: Profili Audio (V2: 6-Rooms Binaural + 10-Band EQ Cuffie) | Play/Prev/Next | Volume */}
                      {v2Enabled && v2Notch && (
                        <div className="flex items-center justify-between gap-2 rounded-xl border border-sky-400/25 bg-sky-500/10 px-2.5 py-1 text-[9.5px]">
                          <div className="flex items-center gap-1 overflow-x-auto scrollbar-none">
                            <span className="font-extrabold text-sky-300 shrink-0">🎧 6-Rooms:</span>
                            {(
                              [
                                { id: 'studio', label: 'Studio' },
                                { id: 'living', label: 'Living' },
                                { id: 'cinema', label: 'Cinema' },
                                { id: 'club', label: 'Club' },
                                { id: 'arena', label: 'Arena' },
                                { id: 'car', label: 'Auto' },
                              ] as Array<{ id: BinauralRoomId; label: string }>
                            ).map((rm) => (
                              <button
                                key={rm.id}
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setBinauralRoom(rm.id);
                                }}
                                className={`rounded-md px-1.5 py-0.5 font-bold transition cursor-pointer ${
                                  binauralRoom === rm.id
                                    ? 'bg-sky-400 text-black'
                                    : 'bg-white/10 text-white/70 hover:text-white'
                                }`}
                              >
                                {rm.label}
                              </button>
                            ))}
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <span className="font-extrabold text-amber-300">EQ 10-Band:</span>
                            {(
                              ['Studio 4K', 'Bass Boost', 'Vocal', 'Harman', 'Late Night'] as HeadphoneEqPresetId[]
                            ).map((eq) => (
                              <button
                                key={eq}
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setHeadphoneEqPreset(eq);
                                }}
                                className={`rounded-md px-1.5 py-0.5 font-bold transition cursor-pointer ${
                                  headphoneEqPreset === eq
                                    ? 'bg-amber-400 text-black'
                                    : 'bg-white/10 text-white/70 hover:text-white'
                                }`}
                              >
                                {eq}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                      <div className="flex items-center justify-between gap-2 w-full pb-0.5">
                        <div className="flex items-center gap-1">
                          {profiles.map((p) => (
                            <button
                              key={p.id}
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setAudioProfile(p.id);
                                try {
                                  localStorage.setItem('jlauncheros_audio_profile_v1', p.id);
                                } catch {
                                  // ignore storage error
                                }
                              }}
                              className={`px-2 py-0.5 rounded-full text-[9.5px] font-semibold transition-all cursor-pointer ${
                                audioProfile === p.id
                                  ? 'bg-sky-500/30 text-sky-200 border border-sky-400/40'
                                  : 'bg-white/[0.06] text-white/55 border border-white/10 hover:text-white'
                              }`}
                            >
                              {p.label}
                            </button>
                          ))}
                        </div>

                        <div className="flex items-center gap-4">
                          <button
                            type="button"
                            onClick={handlePrev}
                            className="p-1 rounded-full text-white/75 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                            title="Traccia precedente"
                          >
                            <SkipBack size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={handleTogglePlay}
                            className="w-7 h-7 rounded-full bg-white text-black flex items-center justify-center hover:scale-105 active:scale-95 transition-all shadow-md shrink-0 cursor-pointer"
                            title={isPlaying ? 'Pausa' : 'Riproduci'}
                          >
                            {isPlaying ? <Pause size={13} fill="black" /> : <Play size={13} fill="black" className="ml-0.5" />}
                          </button>
                          <button
                            type="button"
                            onClick={handleNext}
                            className="p-1 rounded-full text-white/75 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                            title="Traccia successiva"
                          >
                            <SkipForward size={14} />
                          </button>
                        </div>

                        <div className="flex items-center gap-1.5 min-w-[105px]">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              const next = systemVolume === 0 ? 50 : 0;
                              scheduleSystemVolume(next, true);
                            }}
                            className="text-white/70 hover:text-white cursor-pointer"
                            title={systemVolume === 0 ? 'Riattiva audio' : 'Muto'}
                          >
                            {systemVolume === 0 ? <VolumeX size={13} /> : <Volume2 size={13} />}
                          </button>
                          <input
                            type="range"
                            min={0}
                            max={100}
                            value={systemVolume}
                            onClick={(e) => e.stopPropagation()}
                            onChange={(e) => scheduleSystemVolume(Number(e.target.value), false)}
                            onPointerUp={() => scheduleSystemVolume(latestVolumeRef.current, true)}
                            onKeyUp={() => scheduleSystemVolume(latestVolumeRef.current, true)}
                            className="w-20 accent-sky-400 cursor-pointer h-1"
                            title={`Volume: ${systemVolume}%`}
                          />
                        </div>
                      </div>
                    </div>
                  );
                })()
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
              className="flex items-center justify-between w-full h-full px-3 text-white/40"
            >
              {hasActiveTimer ? (
                hasNotch ? (
                  <>
                    <div className="flex items-center gap-1.5 min-w-0 flex-1">
                      <Clock size={12} className={bentoTimerRunning ? 'text-amber-400 animate-pulse' : 'text-sky-400'} />
                      <span className="text-[10px] font-semibold text-white/75 truncate">
                        {timerMode === 'stopwatch' ? 'Crono' : 'Timer'}
                      </span>
                    </div>
                    <div style={{ width: Math.max(notchMetrics.notchWidth + 12, 160) }} className="shrink-0 h-full" />
                    <div className="flex items-center justify-end flex-1">
                      <span className="text-[11px] font-bold font-mono tabular-nums text-amber-400">
                        {Math.floor(bentoTimerSecs / 60).toString().padStart(2, '0')}:
                        {(bentoTimerSecs % 60).toString().padStart(2, '0')}
                      </span>
                    </div>
                  </>
                ) : (
                  <div className="flex items-center justify-between w-full gap-2">
                    <div className="flex items-center gap-1.5">
                      <Clock size={12} className={bentoTimerRunning ? 'text-amber-400 animate-pulse' : 'text-sky-400'} />
                      <span className="text-[10px] font-medium text-white/75">
                        {timerMode === 'stopwatch' ? 'Crono' : 'Timer'}
                      </span>
                    </div>
                    <span className="text-[11px] font-bold font-mono tabular-nums text-amber-400">
                      {Math.floor(bentoTimerSecs / 60).toString().padStart(2, '0')}:
                      {(bentoTimerSecs % 60).toString().padStart(2, '0')}
                    </span>
                  </div>
                )
              ) : !hasNotch && (petProfile || petActivity !== 'idle') ? (
                <div
                  role="button"
                  tabIndex={0}
                  onPointerDown={(e) => e.stopPropagation()}
                  onMouseDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    setActiveTab('ross');
                    setIsMediaExpanded(true);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setActiveTab('ross');
                      setIsMediaExpanded(true);
                    }
                  }}
                  className="flex items-center justify-center w-full gap-2 cursor-pointer"
                >
                  <JarvisPet compact={true} activity={petActivity} profile={petProfile} />
                  <span className="text-[11px] font-medium tracking-wider text-white/70 truncate">
                    {petProfile?.name ?? 'Ross'}
                    {petActivity !== 'idle' ? ` · ${petActivity}` : ''}
                  </span>
                </div>
              ) : !hasNotch ? (
                <div className="flex items-center justify-center w-full gap-2">
                  <div className="w-1.5 h-1.5 rounded-full bg-emerald-400/80 shadow-[0_0_6px_rgba(52,211,153,0.4)]" />
                  <span className="text-[11px] font-medium tracking-wider text-white/70">
                    LaunchMe
                  </span>
                </div>
              ) : petProfile || petActivity !== 'idle' || Object.keys(petAnimations).length > 0 ? (
                <>
                  <div
                    role="button"
                    tabIndex={0}
                    onPointerDown={(e) => e.stopPropagation()}
                    onMouseDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      setActiveTab('ross');
                      setIsMediaExpanded(true);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setActiveTab('ross');
                        setIsMediaExpanded(true);
                      }
                    }}
                    className="flex items-center min-w-0 flex-1 cursor-pointer"
                  >
                    <JarvisPet compact={true} activity={petActivity} profile={petProfile} animations={petAnimations} />
                  </div>
                  <div style={{ width: Math.max(notchMetrics.notchWidth + 12, 160) }} className="shrink-0 h-full" />
                  <div className="flex items-center justify-end flex-1">
                    {petActivity !== 'idle' && (
                      <span className="text-[10px] font-medium text-white/70 truncate">
                        {{
                          typing: 'scrive',
                          thinking: 'pensa',
                          grooving: 'balla',
                          focus: 'concentrata',
                          happy: 'felice',
                          curious: 'curiosa',
                          alert: 'attenta',
                          sleepy: 'riposa',
                        }[petActivity] ?? petActivity}
                      </span>
                    )}
                  </div>
                </>
              ) : null}
            </motion.div>
          )}
        </AnimatePresence>
        </div>

        {/* ── FUNZIONE #2 (GLANCE HANGING SCREENSHOTS) & #4 (APPROVAZIONE CALENDARIO SOTTO IL NOTCH) ── */}
        {(hangingScreenshots.length > 0 || pendingCalendarProposal) && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="pointer-events-auto absolute left-1/2 top-full mt-1.5 flex -translate-x-1/2 flex-col items-center gap-1.5 z-50"
          >
            {/* Card Proposta Calendario con Approvazione Umana Obbligatoria (#4) */}
            {pendingCalendarProposal && (
              <div className="flex items-center gap-2.5 rounded-2xl border border-amber-400/50 bg-neutral-950/95 px-3.5 py-2 text-[11px] text-white shadow-2xl backdrop-blur-2xl whitespace-nowrap">
                <span className="font-extrabold text-amber-300">📅 Appuntamento da {pendingCalendarProposal.sender}:</span>
                <span className="font-semibold text-white/90">
                  {pendingCalendarProposal.title} ({pendingCalendarProposal.date_label} · {pendingCalendarProposal.time_label})
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const pid = pendingCalendarProposal.id;
                    setPendingCalendarProposal(null);
                    void call('system.decideCalendarProposal', { proposal_id: pid, decision: 'approve' });
                    void speakJarvis('Appuntamento approvato e aggiunto al tuo calendario.', { forceVip: true });
                  }}
                  className="rounded-lg bg-emerald-400 px-2.5 py-0.5 text-[10px] font-extrabold text-black hover:bg-emerald-300 cursor-pointer"
                >
                  ✅ Approva
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const pid = pendingCalendarProposal.id;
                    setPendingCalendarProposal(null);
                    void call('system.decideCalendarProposal', { proposal_id: pid, decision: 'reject' });
                  }}
                  className="rounded-lg bg-rose-500/25 border border-rose-400/40 px-2 py-0.5 text-[10px] font-bold text-rose-200 hover:bg-rose-500/40 cursor-pointer"
                >
                  ❌ Ignora
                </button>
              </div>
            )}

            {/* Linguette Screenshot "Appesi" sotto la Tacca (#2 Glance Hanging Screenshots) */}
            {hangingScreenshots.length > 0 && (
              <div className="flex items-center gap-2">
                {hangingScreenshots.map((shot) => (
                  <div
                    key={shot.id}
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.setData('text/plain', shot.path);
                    }}
                    className="group flex items-center gap-2 rounded-2xl border border-sky-400/40 bg-neutral-950/92 px-2.5 py-1.5 text-[10.5px] text-white shadow-2xl backdrop-blur-2xl"
                  >
                    {shot.preview_data_url ? (
                      <img
                        src={shot.preview_data_url}
                        alt={shot.name}
                        className="h-8 w-12 rounded-md border border-white/20 object-cover"
                      />
                    ) : (
                      <div className="flex h-8 w-12 items-center justify-center rounded-md bg-sky-500/20 text-[9px] font-bold text-sky-300">
                        PNG
                      </div>
                    )}
                    <div className="flex flex-col max-w-[120px]">
                      <span className="truncate font-bold text-white">{shot.name}</span>
                      <span className="text-[9px] text-sky-300">📎 Appeso · {shot.time_label}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTab('shelf');
                        setIsMediaExpanded(true);
                        void call('shelf.addFile', { name: shot.name, source_path: shot.path, size_bytes: Math.round(shot.size_kb * 1024) });
                        setHangingScreenshots((prev) => prev.filter((s) => s.id !== shot.id));
                        void call('system.dismissHangingScreenshot', { path: shot.path });
                      }}
                      title="Sposta nella Pocket Shelf"
                      className="rounded-lg bg-sky-500/25 border border-sky-400/40 px-2 py-1 text-[9.5px] font-extrabold text-sky-200 hover:bg-sky-500/40 cursor-pointer"
                    >
                      📥 Shelf
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        void invokeJarvis(`Analizza lo screenshot ${shot.name} appena scattato sul Mac`, 'keyboard');
                      }}
                      title="Chiedi a JARVIS di analizzare questo screenshot"
                      className="rounded-lg bg-emerald-500/25 border border-emerald-400/40 px-2 py-1 text-[9.5px] font-extrabold text-emerald-200 hover:bg-emerald-500/40 cursor-pointer"
                    >
                      🤖 Spiega
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setHangingScreenshots((prev) => prev.filter((s) => s.id !== shot.id));
                        void call('system.dismissHangingScreenshot', { path: shot.path });
                      }}
                      title="Sgancia dalla tacca"
                      className="rounded-full p-1 text-white/50 hover:bg-white/15 hover:text-white cursor-pointer"
                    >
                      <X size={11} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </motion.div>
    </div>
  );
};

export default DynamicNotchOverlay;
