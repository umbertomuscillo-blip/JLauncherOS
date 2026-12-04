import { FC, memo, useCallback, useEffect, useRef, useState } from 'react';
import { Play, Pause, RotateCcw, Minus, Plus, Timer, Watch } from 'lucide-react';
import { useVisibilityPause } from '@/context/VisibilityPauseContext';

export type TimerMode = 'countdown' | 'stopwatch';

interface PrecisionTimerProps {
  mode?: TimerMode;
  onModeChange?: (mode: TimerMode) => void;
  durationMinutes?: number;
  seconds?: number;
  isRunning?: boolean;
  onToggleRun?: () => void;
  onReset?: () => void;
  onSetMinutes?: (mins: number) => void;
  onTimerComplete?: () => void;
  className?: string;
}

const PRESETS = [
  { mins: 5, label: '5m' },
  { mins: 15, label: '15m' },
  { mins: 30, label: '30m' },
  { mins: 60, label: '1h' },
] as const;

export const PrecisionTimer: FC<PrecisionTimerProps> = memo(
  ({
    mode: controlledMode,
    onModeChange,
    durationMinutes: controlledDuration,
    seconds: controlledSeconds,
    isRunning: controlledRunning,
    onToggleRun,
    onReset,
    onSetMinutes,
    onTimerComplete,
    className = '',
  }) => {
    const { isAnimationPaused } = useVisibilityPause();
    const [internalMode, setInternalMode] = useState<TimerMode>('countdown');
    const [internalDuration, setInternalDuration] = useState<number>(5);
    const [internalSeconds, setInternalSeconds] = useState<number>(5 * 60);
    const [internalRunning, setInternalRunning] = useState<boolean>(false);
    const isDraggingRef = useRef(false);
    const rulerRef = useRef<HTMLDivElement | null>(null);

    const isControlled = typeof controlledSeconds === 'number';
    const mode = controlledMode ?? internalMode;
    const durationMinutes = controlledDuration ?? internalDuration;
    const seconds = controlledSeconds ?? internalSeconds;
    const isRunning = controlledRunning ?? internalRunning;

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

    // Fallback tick locale solo se usato in modalità non controllata
    useEffect(() => {
      if (isControlled || !isRunning || isAnimationPaused) return;
      const interval = window.setInterval(() => {
        if (mode === 'stopwatch') {
          setInternalSeconds((prev) => prev + 1);
        } else {
          setInternalSeconds((prev) => {
            if (prev <= 1) {
              setInternalRunning(false);
              playChime();
              onTimerComplete?.();
              return 0;
            }
            return prev - 1;
          });
        }
      }, 1000);
      return () => window.clearInterval(interval);
    }, [isControlled, isRunning, isAnimationPaused, mode, playChime, onTimerComplete]);

    const handleSetMinutes = (mins: number) => {
      const clamped = Math.max(1, Math.min(60, Math.round(mins)));
      if (onSetMinutes) {
        onSetMinutes(clamped);
      } else {
        setInternalRunning(false);
        setInternalMode('countdown');
        setInternalDuration(clamped);
        setInternalSeconds(clamped * 60);
      }
    };

    const handleModeSwitch = (next: TimerMode) => {
      if (onModeChange) {
        onModeChange(next);
      } else {
        setInternalRunning(false);
        setInternalMode(next);
        setInternalSeconds(next === 'stopwatch' ? 0 : internalDuration * 60);
      }
    };

    const handleToggle = () => {
      if (onToggleRun) {
        onToggleRun();
      } else {
        setInternalRunning((p) => !p);
      }
    };

    const handleReset = () => {
      if (onReset) {
        onReset();
      } else {
        setInternalRunning(false);
        setInternalSeconds(mode === 'stopwatch' ? 0 : durationMinutes * 60);
      }
    };

    const formatTime = (totalSecs: number) => {
      const hrs = Math.floor(totalSecs / 3600);
      const mins = Math.floor((totalSecs % 3600) / 60);
      const secs = totalSecs % 60;
      if (hrs > 0) {
        return `${hrs}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
      }
      return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
    };

    const updateFromPointer = (clientX: number, target: HTMLDivElement) => {
      const rect = target.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      const calculatedMins = Math.max(1, Math.min(60, Math.round(ratio * 59) + 1));
      handleSetMinutes(calculatedMins);
    };

    const progressPercent =
      mode === 'countdown' && durationMinutes > 0
        ? Math.max(0, Math.min(100, ((durationMinutes * 60 - seconds) / (durationMinutes * 60)) * 100))
        : 0;

    const rulerIndicatorPercent = Math.max(2, Math.min(98, ((durationMinutes - 1) / 59) * 100));

    return (
      <div
        onClick={(e) => e.stopPropagation()}
        className={`flex flex-col justify-between w-full h-full px-3.5 py-1.5 select-none ${className}`}
      >
        {/* Top Header: Display Digitale, Switch Countdown/Cronometro & Preset */}
        <div className="flex items-center justify-between w-full gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className={`text-2xl font-bold tracking-tight font-mono tabular-nums ${
                isRunning ? 'text-amber-400' : 'text-white'
              }`}
            >
              {formatTime(seconds)}
            </span>

            {/* Switch Countdown / Cronometro */}
            <div className="flex items-center p-0.5 rounded-full bg-white/[0.07] border border-white/10">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleModeSwitch('countdown');
                }}
                className={`flex items-center gap-1 px-2 py-0.5 rounded-full text-[9.5px] font-semibold transition-all cursor-pointer ${
                  mode === 'countdown' ? 'bg-amber-500/25 text-amber-200' : 'text-white/55 hover:text-white'
                }`}
                title="Modalità Timer"
              >
                <Timer size={10} />
                <span>Timer</span>
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleModeSwitch('stopwatch');
                }}
                className={`flex items-center gap-1 px-2 py-0.5 rounded-full text-[9.5px] font-semibold transition-all cursor-pointer ${
                  mode === 'stopwatch' ? 'bg-sky-500/25 text-sky-200' : 'text-white/55 hover:text-white'
                }`}
                title="Modalità Cronometro"
              >
                <Watch size={10} />
                <span>Crono</span>
              </button>
            </div>
          </div>

          {/* Preset Pills + +/- 1m (solo in modalità Countdown) */}
          {mode === 'countdown' && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleSetMinutes(durationMinutes - 1);
                }}
                className="w-5 h-5 rounded-full bg-white/5 hover:bg-white/15 border border-white/10 text-white/75 flex items-center justify-center cursor-pointer active:scale-90"
                title="-1 minuto"
              >
                <Minus size={10} />
              </button>
              {PRESETS.map((p) => (
                <button
                  key={p.mins}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleSetMinutes(p.mins);
                  }}
                  className={`px-2 py-0.5 rounded-full text-[10px] font-medium transition-all cursor-pointer ${
                    durationMinutes === p.mins
                      ? 'bg-white/25 text-white font-bold border border-white/40'
                      : 'bg-white/5 text-white/60 hover:bg-white/10 hover:text-white border border-white/10'
                  }`}
                >
                  {p.label}
                </button>
              ))}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleSetMinutes(durationMinutes + 1);
                }}
                className="w-5 h-5 rounded-full bg-white/5 hover:bg-white/15 border border-white/10 text-white/75 flex items-center justify-center cursor-pointer active:scale-90"
                title="+1 minuto"
              >
                <Plus size={10} />
              </button>
            </div>
          )}

          {/* Controlli Start/Pause/Reset */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleToggle();
              }}
              className={`flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold transition-all shadow-md active:scale-95 cursor-pointer ${
                isRunning
                  ? 'bg-amber-500 text-black hover:bg-amber-400'
                  : 'bg-white text-black hover:bg-white/90'
              }`}
            >
              {isRunning ? (
                <>
                  <Pause size={11} fill="black" />
                  <span>Pausa</span>
                </>
              ) : (
                <>
                  <Play size={11} fill="black" />
                  <span>Avvia</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleReset();
              }}
              className="p-1 rounded-full text-white/60 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              title="Azzera"
            >
              <RotateCcw size={13} />
            </button>
          </div>
        </div>

        {/* Barra di Avanzamento */}
        <div className="w-full h-1 bg-white/10 rounded-full overflow-hidden my-1">
          <div
            className={`h-full rounded-full transition-all duration-300 ${
              mode === 'stopwatch'
                ? 'bg-gradient-to-r from-sky-500 to-cyan-300'
                : 'bg-gradient-to-r from-amber-500 via-orange-400 to-amber-300'
            }`}
            style={{ width: mode === 'stopwatch' ? (isRunning ? '100%' : '0%') : `${progressPercent}%` }}
          />
        </div>

        {/* Righello Meccanico Trascinabile (1 - 60 min) */}
        <div
          ref={rulerRef}
          onClick={(e) => e.stopPropagation()}
          onPointerDown={(e) => {
            if (mode !== 'countdown') return;
            e.stopPropagation();
            isDraggingRef.current = true;
            e.currentTarget.setPointerCapture(e.pointerId);
            updateFromPointer(e.clientX, e.currentTarget);
          }}
          onPointerMove={(e) => {
            if (!isDraggingRef.current || mode !== 'countdown') return;
            e.stopPropagation();
            updateFromPointer(e.clientX, e.currentTarget);
          }}
          onPointerUp={(e) => {
            if (!isDraggingRef.current) return;
            e.stopPropagation();
            isDraggingRef.current = false;
            if (e.currentTarget.hasPointerCapture(e.pointerId)) {
              e.currentTarget.releasePointerCapture(e.pointerId);
            }
          }}
          className={`relative flex items-center justify-between w-full h-7 px-3 rounded-lg bg-black/40 border border-white/10 overflow-hidden touch-none ${
            mode === 'countdown' ? 'cursor-ew-resize' : 'opacity-40 cursor-not-allowed'
          }`}
          title={
            mode === 'countdown'
              ? 'Trascina o clicca sul righello per regolare da 1 a 60 minuti'
              : 'Passa a modalità Timer per usare il righello'
          }
        >
          {/* Indicatore Arancione dinamico */}
          <div
            className="absolute top-0 bottom-0 -translate-x-1/2 w-0.5 bg-amber-400 z-10 shadow-[0_0_8px_rgba(251,191,36,0.85)] transition-[left] duration-75"
            style={{ left: `${rulerIndicatorPercent}%` }}
          />

          {/* Tacche graduate */}
          <div className="flex justify-between items-end w-full h-4 px-1 pointer-events-none" aria-hidden="true">
            {Array.from({ length: 25 }).map((_, i) => {
              const isMajor = i % 4 === 0;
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
  },
);

PrecisionTimer.displayName = 'PrecisionTimer';
export default PrecisionTimer;
