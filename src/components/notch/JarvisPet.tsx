import React, { useEffect, useState } from 'react';

export type JarvisPetMood =
  | 'happy'
  | 'curious'
  | 'alert'
  | 'sleepy'
  | 'grooving'
  | 'typing'
  | 'thinking'
  | 'focus';

export interface JarvisPetProfile {
  name: string;
  species?: 'robot' | 'owl' | 'cat' | 'orb';
  palette?: { body?: string; accent?: string; visor?: string };
  accessory?: 'antenna' | 'headphones' | 'cap' | 'glasses' | 'none';
  personality?: 'curious' | 'calm' | 'playful' | 'focused';
  default_mood?: JarvisPetMood;
  avatar_data_url?: string;
}

export type JarvisPetActivity = JarvisPetMood | 'idle';

interface JarvisPetProps {
  mood?: JarvisPetMood;
  activity?: JarvisPetActivity;
  profile?: JarvisPetProfile | null;
  animations?: Partial<Record<string, string>>;
  compact?: boolean;
  className?: string;
}

const ACTIVITY_TO_VARIANT: Record<JarvisPetActivity, string> = {
  idle: 'idle',
  typing: 'working',
  focus: 'working',
  thinking: 'thinking',
  grooving: 'grooving',
  happy: 'happy',
  curious: 'curious',
  alert: 'alert',
  sleepy: 'sleepy',
};

/**
 * JarvisPet: mascotte originale di Jarvis per la Dynamic Notch.
 * Piccolo robot-gufo pixel art in SVG puro, nessuna dipendenza.
 * Il mood arriva da notch.notify (campo opzionale "mood").
 */
export const JarvisPet: React.FC<JarvisPetProps> = ({
  mood: moodProp,
  activity,
  profile,
  animations,
  compact = true,
  className = '',
}) => {
  const mood: JarvisPetMood =
    activity && activity !== 'idle'
      ? activity
      : moodProp ?? profile?.default_mood ?? 'happy';
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(mq.matches);
    const handler = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  const effectiveActivity: JarvisPetActivity = activity ?? 'idle';
  const mappedVariant = ACTIVITY_TO_VARIANT[effectiveActivity] ?? 'idle';
  const activeVideoSrc =
    !reducedMotion && animations
      ? animations[mappedVariant] ?? animations.idle
      : undefined;
  const bodyColor = profile?.palette?.body ?? '#38BDF8';
  const accentColor = profile?.palette?.accent ?? '#34D399';
  const visorColor = profile?.palette?.visor ?? '#0F172A';
  const petName = profile?.name ?? 'Jarvis';
  const [frame, setFrame] = useState(0);

  useEffect(() => {
    const intervalMs =
      mood === 'typing'
        ? 140
        : mood === 'grooving'
          ? 180
          : mood === 'sleepy'
            ? 900
            : mood === 'thinking'
              ? 600
              : 480;
    const timer = window.setInterval(() => setFrame((f) => (f + 1) % 4), intervalMs);
    return () => window.clearInterval(timer);
  }, [mood]);

  const size = compact ? 34 : 52;
  const bob = mood === 'grooving' && frame % 2 === 0 ? -1 : 0;
  const blink = mood === 'sleepy' || (mood !== 'focus' && frame === 3);
  const antennaColor =
    mood === 'alert'
      ? '#F43F5E'
      : mood === 'curious' || mood === 'typing'
        ? '#38BDF8'
        : mood === 'thinking'
          ? frame % 2 === 0
            ? '#F59E0B'
            : '#FDE68A'
          : mood === 'focus'
            ? '#A78BFA'
            : '#34D399';
  const eyeY = mood === 'thinking' ? 5 : 6;
  const eyeColor = mood === 'alert' ? '#F43F5E' : '#0F172A';

  return (
    <span
      role="img"
      aria-label={`${petName} ${mood}`}
      title={`${petName}: ${mood}`}
      className={`relative inline-flex items-center justify-center shrink-0 ${className}`}
    >
      {activeVideoSrc ? (
        <video
          key={activeVideoSrc}
          src={activeVideoSrc}
          autoPlay
          muted
          loop
          playsInline
          width={size}
          height={size}
          className="rounded-full object-cover transition-opacity duration-200"
          style={{ width: size, height: size, objectPosition: '50% 20%' }}
        />
      ) : profile?.avatar_data_url ? (
        <img
          src={profile.avatar_data_url}
          alt={petName}
          width={size}
          height={size}
          draggable={false}
          className="rounded-full object-cover"
          style={{ width: size, height: size, objectPosition: '50% 20%' }}
        />
      ) : (
      <svg
        width={size}
        height={size}
        viewBox="0 0 16 16"
        shapeRendering="crispEdges"
        style={{
          transform: `translate3d(0, ${bob}px, 0)`,
          transition: 'transform 0.12s ease',
        }}
      >
        {/* Accessorio dal profilo mascotte */}
        {profile?.accessory === 'headphones' && (
          <>
            <rect x="3" y="3" width="10" height="1" fill="#1E293B" />
            <rect x="2" y="4" width="2" height="4" fill="#1E293B" />
            <rect x="12" y="4" width="2" height="4" fill="#1E293B" />
          </>
        )}
        {profile?.accessory === 'cap' && (
          <>
            <rect x="4" y="3" width="8" height="1" fill={accentColor} />
            <rect x="10" y="4" width="4" height="1" fill={accentColor} />
          </>
        )}
        {profile?.accessory === 'glasses' && (
          <>
            <rect x="5" y="5" width="3" height="3" fill="none" stroke="#F8FAFC" />
            <rect x="8" y="5" width="3" height="3" fill="none" stroke="#F8FAFC" />
          </>
        )}
        {/* Antenna con luce di stato */}
        <rect x="7" y="1" width="2" height="2" fill={antennaColor} />
        <rect x="7" y="3" width="2" height="1" fill="#64748B" />
        {/* Orecchie robot */}
        <rect x="2" y="4" width="2" height="3" fill={bodyColor} />
        <rect x="12" y="4" width="2" height="3" fill={bodyColor} />
        {/* Testa */}
        <rect x="4" y="4" width="8" height="6" fill="#E2E8F0" />
        <rect x="4" y="4" width="8" height="1" fill="#F8FAFC" />
        {mood === 'focus' && <rect x="4" y="4" width="8" height="1" fill="#7C3AED" />}
        {/* Visiera */}
        <rect x="5" y="5" width="6" height="3" fill={visorColor} />
        {/* Occhi per mood */}
        {!blink ? (
          <>
            <rect x="6" y={eyeY} width="1" height="1" fill={mood === 'alert' ? eyeColor : '#7DD3FC'} />
            <rect x="9" y={eyeY} width="1" height="1" fill={mood === 'alert' ? eyeColor : '#7DD3FC'} />
          </>
        ) : (
          <>
            <rect x="6" y="6" width="1" height="1" fill="#334155" />
            <rect x="9" y="6" width="1" height="1" fill="#334155" />
          </>
        )}
        {/* Bocca */}
        {mood === 'happy' || mood === 'grooving' ? (
          <rect x="7" y="9" width="2" height="1" fill="#34D399" />
        ) : mood === 'curious' ? (
          <rect x="7" y="9" width="1" height="1" fill="#38BDF8" />
        ) : mood === 'alert' ? (
          <rect x="7" y="9" width="2" height="1" fill="#F43F5E" />
        ) : mood === 'focus' ? (
          <rect x="7" y="9" width="2" height="1" fill="#A78BFA" />
        ) : mood === 'typing' || mood === 'thinking' ? (
          <rect x="7" y="9" width="1" height="1" fill="#F59E0B" />
        ) : (
          <rect x="7" y="9" width="2" height="1" fill="#64748B" />
        )}
        {/* Corpo */}
        <rect x="5" y="10" width="6" height="4" fill={bodyColor} />
        <rect x="7" y="11" width="2" height="2" fill={antennaColor} />
        {/* Braccia */}
        <rect
          x="3"
          y={
            mood === 'typing'
              ? frame % 2 === 0
                ? 12
                : 11
              : mood === 'grooving' && frame % 2 === 0
                ? 10
                : 11
          }
          width="2"
          height="2"
          fill="#0284C7"
        />
        <rect
          x="11"
          y={
            mood === 'typing'
              ? frame % 2 === 1
                ? 12
                : 11
              : mood === 'grooving' && frame % 2 === 1
                ? 10
                : 11
          }
          width="2"
          height="2"
          fill="#0284C7"
        />
        {/* Piedi */}
        <rect x="5" y="14" width="2" height="1" fill="#475569" />
        <rect x="9" y="14" width="2" height="1" fill="#475569" />
        {/* Zzz per sleepy */}
        {mood === 'sleepy' && frame % 2 === 0 && (
          <rect x="12" y="1" width="2" height="1" fill="#94A3B8" />
        )}
        {/* Mini tastiera: Jarvis al lavoro */}
        {mood === 'typing' && (
          <>
            <rect x="3" y="14" width="10" height="2" fill="#1E293B" />
            <rect x={frame % 2 === 0 ? 5 : 9} y="14" width="2" height="1" fill="#38BDF8" />
            <rect x="7" y="15" width="2" height="1" fill="#475569" />
          </>
        )}
        {/* Pensierini che salgono */}
        {mood === 'thinking' && (
          <>
            <rect x="12" y="3" width="1" height="1" fill="#F59E0B" />
            {frame >= 1 && <rect x="13" y="2" width="1" height="1" fill="#FBBF24" />}
            {frame >= 2 && <rect x="14" y="1" width="1" height="1" fill="#FDE68A" />}
          </>
        )}
      </svg>
      )}
    </span>
  );
};

export default JarvisPet;
