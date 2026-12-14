import { FC, memo, useEffect, useState } from 'react';
import { Sparkles, BookOpen, MessageSquare } from 'lucide-react';
import { JarvisPet, type JarvisPetActivity, type JarvisPetProfile } from '@/components/notch/JarvisPet';
import { useIPCBridge } from '@/context/IPCBridgeContext';
import { getUniHubUpcomingEvents } from '@/services/tauriBridge';
import { useVisibilityPause } from '@/context/VisibilityPauseContext';
import type { WidgetConfig, WidgetSize } from '~types';

interface PixelPetWidgetProps {
  widget: WidgetConfig;
  size?: WidgetSize;
}

const ACTIVITY_LABEL_IT: Record<string, string> = {
  idle: 'Pronta',
  happy: 'Pronta',
  thinking: 'Sta pensando',
  grooving: 'Ascolta musica',
  focus: 'Concentrata',
};

export const PixelPetWidget: FC<PixelPetWidgetProps> = memo(({ size = '2x2' }) => {
  const { isAnimationPaused } = useVisibilityPause();
  const { call, subscribe, isAuthenticated } = useIPCBridge();
  const [profile, setProfile] = useState<JarvisPetProfile | null>(() => {
    try {
      const raw = localStorage.getItem('jlauncher_pet_profile');
      return raw ? (JSON.parse(raw) as JarvisPetProfile) : null;
    } catch {
      return null;
    }
  });
  const [animations, setAnimations] = useState<Partial<Record<string, string>>>(() => {
    try {
      const raw = localStorage.getItem('jlauncher_pet_animations');
      return raw ? (JSON.parse(raw) as Partial<Record<string, string>>) : {};
    } catch {
      return {};
    }
  });
  const [activity] = useState<JarvisPetActivity>('idle');
  const [nextEvent, setNextEvent] = useState<string>('Nessun impegno oggi');
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    const load = async () => {
      try {
        const res = await call('pet.getCachedState', {}).catch(() => null);
        const unwrapped =
          res && typeof res === 'object' && 'result' in res ? (res as { result?: unknown }).result : res;
        if (mounted && unwrapped && typeof unwrapped === 'object') {
          const r = unwrapped as {
            profile?: JarvisPetProfile;
            avatar_data_url?: string;
            animations?: Partial<Record<string, string>>;
          };
          if (r.profile || r.avatar_data_url) {
            setProfile((prev) => {
              const next: JarvisPetProfile = {
                ...(prev ?? { name: 'Ross' }),
                ...(r.profile ?? {}),
                ...(r.avatar_data_url ? { avatar_data_url: r.avatar_data_url } : {}),
              };
              try {
                localStorage.setItem('jlauncher_pet_profile', JSON.stringify(next));
              } catch {
                // ignore storage quota errors
              }
              return next;
            });
          }
          if (r.animations && Object.keys(r.animations).length > 0) {
            setAnimations(r.animations);
            try {
              localStorage.setItem('jlauncher_pet_animations', JSON.stringify(r.animations));
            } catch {
              // ignore storage quota errors
            }
          }
        }
      } catch {
        // fallback silenzioso al profilo in localStorage
      }
      if (isAnimationPaused) return;
      try {
        const events = await getUniHubUpcomingEvents().catch(() => []);
        if (mounted && Array.isArray(events) && events.length > 0) {
          const ev = events[0];
          if (ev?.title) {
            setNextEvent(ev.title);
          }
        }
      } catch {
        // stato vuoto onesto
      }
    };
    void load();
    return () => {
      mounted = false;
    };
  }, [call, isAuthenticated, isAnimationPaused]);

  useEffect(() => {
    const unsub = subscribe('event.bridge.petProfile', (payload: unknown) => {
      if (!payload || typeof payload !== 'object') return;
      const p = payload as {
        profile?: JarvisPetProfile;
        image_base64?: string;
        mime?: string;
        animations?: Partial<Record<string, string>>;
      };
      if (p.profile || (p.image_base64 && p.mime)) {
        setProfile((prev) => {
          const next: JarvisPetProfile = {
            ...(prev ?? { name: 'Ross' }),
            ...(p.profile ?? {}),
            ...(p.image_base64 && p.mime ? { avatar_data_url: `data:${p.mime};base64,${p.image_base64}` } : {}),
          };
          try {
            localStorage.setItem('jlauncher_pet_profile', JSON.stringify(next));
          } catch {
            // ignore
          }
          return next;
        });
      }
      if (p.animations && Object.keys(p.animations).length > 0) {
        setAnimations(p.animations);
        try {
          localStorage.setItem('jlauncher_pet_animations', JSON.stringify(p.animations));
        } catch {
          // ignore
        }
      }
    });

    const onStorage = (e: StorageEvent) => {
      if (e.key === 'jlauncher_pet_profile' && e.newValue) {
        try {
          setProfile(JSON.parse(e.newValue) as JarvisPetProfile);
        } catch {
          // ignore
        }
      } else if (e.key === 'jlauncher_pet_animations' && e.newValue) {
        try {
          setAnimations(JSON.parse(e.newValue) as Partial<Record<string, string>>);
        } catch {
          // ignore
        }
      }
    };
    window.addEventListener('storage', onStorage);
    return () => {
      unsub();
      window.removeEventListener('storage', onStorage);
    };
  }, [subscribe]);

  const assistantName = profile?.name?.trim() || 'Ross';
  const statusText = ACTIVITY_LABEL_IT[activity] ?? 'Pronta';

  const triggerAction = async (kind: 'ask' | 'briefing' | 'focus') => {
    if (kind === 'focus') {
      setFeedback('Focus studio avviato');
      await call('system.setFocusMode', { mode: 'STUDY', duration_minutes: 45 }).catch(() => null);
    } else {
      const label = kind === 'briefing' ? 'Briefing richiesto' : 'Richiesta inviata';
      setFeedback(label);
      await call('ross.enqueueRequest', {
        type: kind === 'briefing' ? 'ross.briefing.request' : 'ross.ask',
        text: kind === 'briefing' ? 'Briefing dal widget launcher' : 'Chiedi dal widget launcher',
      }).catch(() => null);
    }
    window.setTimeout(() => setFeedback(null), 2500);
  };

  if (size === '1x1') {
    return (
      <div className="w-full h-full flex flex-col items-center justify-between p-2.5 text-white select-none">
        <div className="w-12 h-12 flex items-center justify-center">
          <JarvisPet profile={profile} animations={animations} activity={activity} />
        </div>
        <div className="text-center leading-tight">
          <div className="text-xs font-semibold truncate max-w-[96px]">{assistantName}</div>
          <div className="text-[10px] text-white/60 truncate">{statusText}</div>
        </div>
      </div>
    );
  }

  if (size === '2x1') {
    return (
      <div className="w-full h-full flex items-center gap-3 px-3.5 py-2.5 text-white select-none">
        <div className="w-12 h-12 shrink-0 flex items-center justify-center">
          <JarvisPet profile={profile} animations={animations} activity={activity} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="text-sm font-semibold truncate">{assistantName}</span>
            <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-white/10 text-white/80">
              {statusText}
            </span>
          </div>
          <p className="text-xs text-white/65 truncate mt-0.5">{nextEvent}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full h-full flex flex-col justify-between p-3.5 text-white select-none bg-[var(--lg-bg)] border border-[var(--lg-border)] rounded-[var(--lg-radius)] backdrop-blur-2xl">
      <div className="flex items-center gap-3">
        <div className="w-14 h-14 shrink-0 flex items-center justify-center rounded-2xl bg-white/5 border border-white/10">
          <JarvisPet profile={profile} animations={animations} activity={activity} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="text-base font-semibold tracking-tight truncate">{assistantName}</span>
            <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/25">
              Muse
            </span>
          </div>
          <div className="text-xs text-white/65 mt-0.5">{feedback ?? statusText}</div>
        </div>
      </div>

      <div className="rounded-xl bg-white/[0.04] border border-white/10 px-3 py-2 text-xs text-white/80">
        <div className="text-[10px] uppercase tracking-wider text-white/45 mb-0.5">Prossimo impegno</div>
        <div className="truncate">{nextEvent}</div>
      </div>

      <div className="grid grid-cols-3 gap-1.5">
        <button
          type="button"
          onClick={() => void triggerAction('ask')}
          className="flex items-center justify-center gap-1 rounded-xl bg-white/10 hover:bg-white/15 active:scale-95 transition px-2 py-1.5 text-[11px] font-medium"
        >
          <MessageSquare className="w-3 h-3" />
          <span>Chiedi</span>
        </button>
        <button
          type="button"
          onClick={() => void triggerAction('briefing')}
          className="flex items-center justify-center gap-1 rounded-xl bg-white/10 hover:bg-white/15 active:scale-95 transition px-2 py-1.5 text-[11px] font-medium"
        >
          <Sparkles className="w-3 h-3" />
          <span>Briefing</span>
        </button>
        <button
          type="button"
          onClick={() => void triggerAction('focus')}
          className="flex items-center justify-center gap-1 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 border border-amber-400/25 active:scale-95 transition px-2 py-1.5 text-[11px] font-medium"
        >
          <BookOpen className="w-3 h-3" />
          <span>Focus studio</span>
        </button>
      </div>
    </div>
  );
});

PixelPetWidget.displayName = 'PixelPetWidget';
export default PixelPetWidget;
