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

interface JarvisPetProps {
  mood?: JarvisPetMood;
  compact?: boolean;
  className?: string;
}

/**
 * JarvisPet: mascotte originale di Jarvis per la Dynamic Notch.
 * Piccolo robot-gufo pixel art in SVG puro, nessuna dipendenza.
 * Il mood arriva da notch.notify (campo opzionale "mood").
 */
export const JarvisPet: React.FC<JarvisPetProps> = ({
  mood = 'happy',
  compact = true,
  className = '',
}) => {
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

  const size = compact ? 26 : 52;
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
      aria-label={`JarvisPet ${mood}`}
      title={`JarvisPet: ${mood}`}
      className={`relative inline-flex items-center justify-center shrink-0 ${className}`}
    >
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
        {/* Antenna con luce di stato */}
        <rect x="7" y="1" width="2" height="2" fill={antennaColor} />
        <rect x="7" y="3" width="2" height="1" fill="#64748B" />
        {/* Orecchie robot */}
        <rect x="2" y="4" width="2" height="3" fill="#38BDF8" />
        <rect x="12" y="4" width="2" height="3" fill="#38BDF8" />
        {/* Testa */}
        <rect x="4" y="4" width="8" height="6" fill="#E2E8F0" />
        <rect x="4" y="4" width="8" height="1" fill="#F8FAFC" />
        {mood === 'focus' && <rect x="4" y="4" width="8" height="1" fill="#7C3AED" />}
        {/* Visiera */}
        <rect x="5" y="5" width="6" height="3" fill="#0F172A" />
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
        <rect x="5" y="10" width="6" height="4" fill="#38BDF8" />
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
    </span>
  );
};

export default JarvisPet;
