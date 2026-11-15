import { FC, memo, useCallback, useEffect, useRef, useState } from 'react';
import { Play, Pause, RotateCcw } from 'lucide-react';
import { useVisibilityPause } from '@/context/VisibilityPauseContext';

interface PrecisionTimerProps {
  onTimerComplete?: () => void;
  className?: string;
}

export const PrecisionTimer: FC<PrecisionTimerProps> = memo(({ onTimerComplete, className = '' }) => {
  const { isAnimationPaused } = useVisibilityPause();
  const [durationMinutes, setDurationMinutes] = useState<number>(25);
  const [remainingSeconds, setRemainingSeconds] = useState<number>(25 * 60);
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const rulerRef = useRef<HTMLDivElement | null>(null);

  // Sintetizzatore Web Audio per il Chime elegante armonico (D5 -> A5)
  const playChime = useCallback(() => {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(587.33, ctx.currentTime); // D5
      osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.3); // A5
      gain.gain.setValueAtTime(0.25, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 1.2);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.onended = () => {
        void ctx.close().catch((err) => {
          console.warn('[PrecisionTimer] Errore chiusura AudioContext:', err);
        });
      };
      osc.start();
      osc.stop(ctx.currentTime + 1.2);
    } catch (e) {
      console.warn('[PrecisionTimer] Web Audio non disponibile:', e);
    }
  }, []);

  // Timer Tick: rispetta isAnimationPaused (0% CPU)
  useEffect(() => {
    if (!isRunning || isAnimationPaused) return;

    const interval = window.setInterval(() => {
      setRemainingSeconds((prev) => {
        if (prev <= 1) {
          setIsRunning(false);
          playChime();
          onTimerComplete?.();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(interval);
  }, [isRunning, isAnimationPaused, playChime, onTimerComplete]);

  const handleSetPreset = (mins: number) => {
    setIsRunning(false);
    setDurationMinutes(mins);
    setRemainingSeconds(mins * 60);
  };

  const handleReset = () => {
    setIsRunning(false);
    setRemainingSeconds(durationMinutes * 60);
  };

  const formatTime = (totalSecs: number) => {
    const mins = Math.floor(totalSecs / 60);
    const secs = totalSecs % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  // Percentuale di avanzamento per la barra di progresso
  const progressPercent =
    durationMinutes > 0
      ? Math.max(0, Math.min(100, ((durationMinutes * 60 - remainingSeconds) / (durationMinutes * 60)) * 100))
      : 0;

  return (
    <div className={`flex flex-col justify-between w-full h-full px-4 py-2 select-none ${className}`}>
      {/* Top Header: Display Digitale & Preset Rapidit */}
      <div className="flex items-center justify-between w-full">
        <div className="flex items-baseline gap-2.5">
          <span
            className={`text-2xl font-bold tracking-tight font-mono tabular-nums ${
              isRunning ? 'text-amber-400' : 'text-white'
            }`}
          >
            {formatTime(remainingSeconds)}
          </span>
          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/20 text-amber-300 border border-amber-500/30">
            {durationMinutes} min
          </span>
        </div>

        {/* Preset Pills */}
        <div className="flex items-center gap-1.5">
          {[5, 15, 25, 50].map((mins) => (
            <button
              key={mins}
              type="button"
              onClick={() => handleSetPreset(mins)}
              className={`px-2 py-0.5 rounded-full text-[10px] font-medium transition-all ${
                durationMinutes === mins
                  ? 'bg-white/25 text-white font-bold border border-white/40'
                  : 'bg-white/5 text-white/60 hover:bg-white/10 hover:text-white border border-white/10'
              }`}
            >
              {mins}m
            </button>
          ))}
        </div>

        {/* Controlli Start/Pause/Reset */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setIsRunning(!isRunning)}
            className={`flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold transition-all shadow-md active:scale-95 ${
              isRunning
                ? 'bg-amber-500 text-black hover:bg-amber-400'
                : 'bg-white text-black hover:bg-white/90'
            }`}
          >
            {isRunning ? (
              <>
                <Pause size={12} fill="black" />
                <span>Pausa</span>
              </>
            ) : (
              <>
                <Play size={12} fill="black" />
                <span>Avvia</span>
              </>
            )}
          </button>
          <button
            type="button"
            onClick={handleReset}
            className="p-1 rounded-full text-white/60 hover:text-white hover:bg-white/10 transition-colors"
            title="Azzera timer"
          >
            <RotateCcw size={13} />
          </button>
        </div>
      </div>

      {/* Barra di Avanzamento Morbida */}
      <div className="w-full h-1 bg-white/10 rounded-full overflow-hidden my-1.5">
        <div
          className="h-full bg-gradient-to-r from-amber-500 via-orange-400 to-amber-300 rounded-full transition-all duration-300"
          style={{ width: `${progressPercent}%` }}
        />
      </div>

      {/* Righello Meccanico Graduato Apple Style (IMG_0154.PNG) */}
      <div
        ref={rulerRef}
        className="relative flex items-center justify-between w-full h-7 px-3 rounded-lg bg-black/40 border border-white/10 overflow-hidden cursor-pointer"
        onClick={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const clickX = e.clientX - rect.left;
          const ratio = Math.max(0, Math.min(1, clickX / rect.width));
          const calculatedMins = Math.max(1, Math.round(ratio * 60));
          handleSetPreset(calculatedMins);
        }}
        title="Trascina o fai clic sul righello per impostare i minuti"
      >
        {/* Indicatore Centrale Arancione */}
        <div className="absolute top-0 bottom-0 left-1/2 -translate-x-1/2 w-0.5 bg-amber-400 z-10 shadow-[0_0_8px_rgba(251,191,36,0.8)]" />

        {/* Tacche graduate */}
        <div className="flex justify-between items-end w-full h-4 px-1" aria-hidden="true">
          {Array.from({ length: 25 }).map((_, i) => {
            const isMajor = i % 5 === 0;
            return (
              <div
                key={i}
                className={`w-[1px] rounded-full transition-all ${
                  isMajor ? 'h-3.5 bg-white/70' : 'h-2 bg-white/25'
                }`}
              />
            );
          })}
        </div>
      </div>
    </div>
  );
});

PrecisionTimer.displayName = 'PrecisionTimer';
export default PrecisionTimer;
