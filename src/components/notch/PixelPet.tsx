import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useVisibilityPause } from '@/context/VisibilityPauseContext';

export type RhythmGenre = 'house' | 'reggaeton' | 'rap' | 'chill' | 'auto';

export interface PixelPetProps {
  mood?: 'happy' | 'sleepy' | 'curious' | 'grooving';
  isPlayingMusic?: boolean;
  genre?: RhythmGenre;
  trackTitle?: string;
  compact?: boolean;
  isAlert?: boolean;
  className?: string;
}

/**
 * Determina l'intervallo temporale in millisecondi in base al genere musicale o al titolo della traccia.
 * Modella il beat reale (BPM) per sincronizzare il movimento a 4 frame della mascotte pixel art.
 */
export function detectGenreCadence(
  genre?: RhythmGenre,
  trackTitle?: string,
): { intervalMs: number; genreLabel: string } {
  if (genre === 'house') return { intervalMs: 155, genreLabel: 'House (128 BPM)' };
  if (genre === 'reggaeton') return { intervalMs: 220, genreLabel: 'Reggaeton (100 BPM)' };
  if (genre === 'rap') return { intervalMs: 260, genreLabel: 'Rap / Lo-Fi (88 BPM)' };
  if (genre === 'chill') return { intervalMs: 340, genreLabel: 'Chillout (70 BPM)' };

  // Euristica automatica basata su parole chiave del titolo o artista
  const lower = (trackTitle || '').toLowerCase();
  if (/dance|house|edm|club|techno|electro|remix|dj/.test(lower)) {
    return { intervalMs: 155, genreLabel: 'House Beat' };
  }
  if (/reggaeton|latin|trap|dembow|perreo|bailando|ritmo/.test(lower)) {
    return { intervalMs: 220, genreLabel: 'Reggaeton Beat' };
  }
  if (/rap|drill|hip hop|r&b|lo-fi|chill|flow/.test(lower)) {
    return { intervalMs: 260, genreLabel: 'Rap Flow' };
  }
  return { intervalMs: 195, genreLabel: 'Grooving Beat' };
}

export const PixelPet: React.FC<PixelPetProps> = ({
  isPlayingMusic = false,
  genre = 'auto',
  trackTitle,
  compact = false,
  isAlert = false,
  className = '',
}) => {
  const { isAnimationPaused } = useVisibilityPause();
  const [frame, setFrame] = useState<number>(0);
  const [petAction, setPetAction] = useState<'idle' | 'heart' | 'alert'>('idle');
  const [speech, setSpeech] = useState<string>('');
  const [petCount, setPetCount] = useState<number>(0);

  const { intervalMs, genreLabel } = useMemo(
    () => detectGenreCadence(genre, trackTitle),
    [genre, trackTitle],
  );

  // 1. Timer di animazione sprite: M4 Edge-First (0% CPU se la finestra è in pausa)
  useEffect(() => {
    if (isAnimationPaused) return;

    const currentInterval = isPlayingMusic ? intervalMs : 480;
    const interval = window.setInterval(() => {
      setFrame((prev) => (prev + 1) % 4);
    }, currentInterval);

    return () => {
      window.clearInterval(interval);
    };
  }, [isPlayingMusic, intervalMs, isAnimationPaused]);

  // 2. Reazione ad avvisi o stimolo vocale JARVIS
  useEffect(() => {
    if (isAlert) {
      setPetAction('alert');
      setSpeech('JARVIS Online');
      const timer = window.setTimeout(() => {
        setPetAction('idle');
        setSpeech('');
      }, 3000);
      return () => window.clearTimeout(timer);
    }
  }, [isAlert]);

  // 3. Interazione clic: accarezza la mascotte
  const handlePetClick = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    setPetCount((prev) => prev + 1);
    setPetAction('heart');

    const phrases = [
      'Purrr...',
      '120 Hz ProMotion!',
      'M4 Silicon Chill',
      'Focus JARVIS',
      'Volume al top 🎵',
      'Grooving with you!',
    ];
    const phrase = phrases[Math.floor(Math.random() * phrases.length)] || 'Purrr...';
    setSpeech(phrase);

    window.setTimeout(() => {
      setPetAction('idle');
      setSpeech('');
    }, 2400);
  }, []);

  const tailOffset = frame % 2 === 0 ? 0 : 1;
  const isBlink = !isPlayingMusic && frame === 3;
  const isHeadBob = isPlayingMusic && frame % 2 === 0;

  // Render COMPATTO per il Dynamic Notch Overlay
  if (compact) {
    return (
      <button
        type="button"
        onClick={handlePetClick}
        aria-label="PixelPet nel Dynamic Notch"
        title={speech || (isPlayingMusic ? `PixelPet: ${genreLabel}` : 'PixelPet a riposo')}
        className={`relative inline-flex items-center justify-center p-1 rounded-full transition-transform active:scale-90 hover:bg-white/10 ${className}`}
      >
        <svg
          width="24"
          height="24"
          viewBox="0 0 16 16"
          shapeRendering="crispEdges"
          style={{
            transform: isHeadBob ? 'translate3d(0, -1px, 0)' : 'translate3d(0, 0, 0)',
            transition: 'transform 0.12s ease',
          }}
        >
          {/* Orecchie */}
          <rect x="3" y="2" width="2" height="2" fill="#F59E0B" />
          <rect x="10" y="2" width="2" height="2" fill="#F59E0B" />
          <rect x="4" y="3" width="1" height="1" fill="#FDE68A" />
          <rect x="10" y="3" width="1" height="1" fill="#FDE68A" />
          {/* Testa */}
          <rect x="3" y="4" width="9" height="5" fill="#FBBF24" />
          {/* Occhi */}
          {!isBlink ? (
            <>
              <rect x="4" y="5" width="2" height="2" fill="#111827" />
              <rect x="9" y="5" width="2" height="2" fill="#111827" />
              <rect x="4" y="5" width="1" height="1" fill="#FFFFFF" />
              <rect x="9" y="5" width="1" height="1" fill="#FFFFFF" />
            </>
          ) : (
            <>
              <rect x="4" y="6" width="2" height="1" fill="#111827" />
              <rect x="9" y="6" width="2" height="1" fill="#111827" />
            </>
          )}
          {/* Naso */}
          <rect x="7" y="7" width="1" height="1" fill="#F43F5E" />
          {/* Corpo */}
          <rect x="4" y="9" width="7" height="5" fill="#F59E0B" />
          <rect x="5" y="10" width="5" height="3" fill="#FEF3C7" />
          {/* Zampe */}
          <rect x="4" y="13" width="2" height="2" fill="#FFFFFF" />
          <rect x="9" y="13" width="2" height="2" fill="#FFFFFF" />
          {/* Coda */}
          <rect x={11} y={11 - tailOffset} width="2" height="2" fill="#D97706" />
          <rect x={12 + tailOffset} y={9 - tailOffset} width="2" height="2" fill="#F59E0B" />
          {/* Reazione Cuoricino */}
          {petAction === 'heart' && (
            <path d="M12 1h1v1h1V1h1v2h-1v1h-1v1h-1V4h-1V3h1V1z" fill="#FF3B30" />
          )}
          {/* Reazione Allerta / Stimolo */}
          {petAction === 'alert' && (
            <rect x="7" y="1" width="1" height="2" fill="#38BDF8" />
          )}
        </svg>

        {speech && (
          <span className="absolute -top-6 left-1/2 -translate-x-1/2 px-1.5 py-0.5 rounded bg-black/90 border border-white/20 text-[9px] font-medium text-emerald-300 whitespace-nowrap shadow-md pointer-events-none z-50">
            {speech}
          </span>
        )}
      </button>
    );
  }

  // Render STANDARD WIDGET (Griglia LaunchMe)
  return (
    <button
      type="button"
      onClick={handlePetClick}
      aria-label="PixelPet Companion"
      className={`group relative flex flex-col items-center justify-between p-3 rounded-2xl bg-white/[0.06] hover:bg-white/[0.1] border border-white/10 text-white select-none transition-all duration-200 active:scale-98 cursor-pointer shadow-lg backdrop-blur-xl ${className}`}
    >
      {/* Header status bar */}
      <div className="flex items-center justify-between w-full text-[10px] text-white/60">
        <span className="font-semibold text-white/80">PixelPet</span>
        <span className="px-1.5 py-0.2 rounded-full bg-white/10 text-[9px]">
          {isPlayingMusic ? genreLabel : `${petCount} carezze`}
        </span>
      </div>

      {/* Sprite centrale con micro-animazioni */}
      <div className="relative my-2 flex items-center justify-center">
        <svg
          width="48"
          height="48"
          viewBox="0 0 16 16"
          shapeRendering="crispEdges"
          className="drop-shadow-md"
          style={{
            transform: isHeadBob ? 'translate3d(0, -2px, 0)' : 'translate3d(0, 0, 0)',
            transition: 'transform 0.14s ease-out',
          }}
        >
          {/* Orecchie */}
          <rect x="3" y="2" width="2" height="2" fill="#F59E0B" />
          <rect x="10" y="2" width="2" height="2" fill="#F59E0B" />
          <rect x="4" y="3" width="1" height="1" fill="#FDE68A" />
          <rect x="10" y="3" width="1" height="1" fill="#FDE68A" />
          {/* Testa */}
          <rect x="3" y="4" width="9" height="5" fill="#FBBF24" />
          {/* Occhi */}
          {!isBlink ? (
            <>
              <rect x="4" y="5" width="2" height="2" fill="#111827" />
              <rect x="9" y="5" width="2" height="2" fill="#111827" />
              <rect x="4" y="5" width="1" height="1" fill="#FFFFFF" />
              <rect x="9" y="5" width="1" height="1" fill="#FFFFFF" />
            </>
          ) : (
            <>
              <rect x="4" y="6" width="2" height="1" fill="#111827" />
              <rect x="9" y="6" width="2" height="1" fill="#111827" />
            </>
          )}
          {/* Naso / Musetto */}
          <rect x="7" y="7" width="1" height="1" fill="#F43F5E" />
          {/* Corpo seduto */}
          <rect x="4" y="9" width="7" height="5" fill="#F59E0B" />
          <rect x="5" y="10" width="5" height="3" fill="#FEF3C7" />
          {/* Zampe anteriori */}
          <rect x="4" y="13" width="2" height="2" fill="#FFFFFF" />
          <rect x="9" y="13" width="2" height="2" fill="#FFFFFF" />
          {/* Coda animata */}
          <rect x={11} y={11 - tailOffset} width="2" height="2" fill="#D97706" />
          <rect x={12 + tailOffset} y={9 - tailOffset} width="2" height="2" fill="#F59E0B" />
          {/* Cuoricino accarezzamento */}
          {petAction === 'heart' && (
            <path d="M12 1h1v1h1V1h1v2h-1v1h-1v1h-1V4h-1V3h1V1z" fill="#FF3B30" />
          )}
          {/* Luce stimolo */}
          {petAction === 'alert' && (
            <rect x="7" y="1" width="2" height="2" fill="#38BDF8" />
          )}
        </svg>

        {/* Fumetto Dialogo */}
        {speech && (
          <div className="absolute -top-7 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-full bg-emerald-500/90 text-black text-[10px] font-bold shadow-md whitespace-nowrap animate-bounce">
            {speech}
          </div>
        )}
      </div>

      {/* Footer didascalia */}
      <div className="flex flex-col text-center w-full">
        <span className="text-xs font-semibold text-white/95 leading-tight truncate">
          {isPlayingMusic ? (trackTitle ? trackTitle : 'Grooving') : 'Companion M4'}
        </span>
        <span className="text-[10px] text-white/50 leading-tight">
          {isPlayingMusic ? 'Tempo sincronizzato' : 'Tocca per fusa'}
        </span>
      </div>
    </button>
  );
};

export default PixelPet;
