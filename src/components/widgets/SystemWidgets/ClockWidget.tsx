import { memo, useEffect, useRef, useState, type FC } from 'react';
import { Globe, Sun, Moon } from 'lucide-react';
import type { ClockWidgetStyle, WidgetConfig, WidgetSize } from '~types';
import { useVisibilityPause } from '@/context/VisibilityPauseContext';
import { useNightLabV2Store } from '@/stores/useNightLabV2Store';

interface ClockWidgetProps {
  widget: WidgetConfig;
  size?: WidgetSize;
}

export const ClockWidget: FC<ClockWidgetProps> = memo(({ widget, size = widget.size }) => {
  const { isAnimationPaused } = useVisibilityPause();
  const [time, setTime] = useState<Date>(() => new Date());

  const secondHandRef = useRef<HTMLDivElement | null>(null);
  const minuteHandRef = useRef<HTMLDivElement | null>(null);
  const hourHandRef = useRef<HTMLDivElement | null>(null);

  const style: ClockWidgetStyle =
    (widget.settings?.style as ClockWidgetStyle) || 'analog';
  const v2Enabled = useNightLabV2Store((s) => s.enabled);
  const v2Widgets = useNightLabV2Store((s) => s.features.widgetsV2);

  // Sweeping / Quartz animation loop per orologi analogici (incluso Mondaine #1.5!)
  useEffect(() => {
    if (isAnimationPaused || (style !== 'analog' && style !== 'braun' && style !== 'mondaine')) return;

    let animId: number;
    const updateSweepingClock = () => {
      const now = new Date();
      const ms = now.getMilliseconds();
      const s = now.getSeconds();
      const m = now.getMinutes();
      const h = now.getHours();

      // Per Braun: scatto netto al quarzo; per Mondaine: sweep SBB 58.5s + breve pausa a ore 12; Analog: continuo
      const secFloat = s + ms / 1000;
      const secDeg =
        style === 'braun'
          ? s * 6
          : style === 'mondaine'
            ? Math.min(360, (secFloat / 58.5) * 360)
            : secFloat * 6;
      const minDeg = (m + s / 60) * 6;
      const hourDeg = ((h % 12) + m / 60) * 30;

      if (secondHandRef.current) {
        secondHandRef.current.style.transform = `rotateZ(${secDeg}deg) translateZ(0)`;
      }
      if (minuteHandRef.current) {
        minuteHandRef.current.style.transform = `rotateZ(${minDeg}deg) translateZ(0)`;
      }
      if (hourHandRef.current) {
        hourHandRef.current.style.transform = `rotateZ(${hourDeg}deg) translateZ(0)`;
      }

      animId = requestAnimationFrame(updateSweepingClock);
    };

    animId = requestAnimationFrame(updateSweepingClock);

    return () => {
      cancelAnimationFrame(animId);
    };
  }, [isAnimationPaused, style]);

  // Aggiornamento discreto ogni secondo per orologio digitale e world clock
  useEffect(() => {
    if (isAnimationPaused || style === 'analog' || style === 'braun' || style === 'mondaine') return;

    const timer = window.setInterval(() => {
      setTime(new Date());
    }, 1000);

    return () => window.clearInterval(timer);
  }, [isAnimationPaused, style]);

  // ───────────────────────── 1. ANALOG SWISS CLOCK (#1.1) ─────────────────────────
  if (style === 'analog') {
    const isSmall = size === '1x1';
    const isWide = size === '2x1';
    const dialSize = isSmall ? 'w-24 h-24' : isWide ? 'w-24 h-24' : 'w-40 h-40';

    if (v2Enabled && v2Widgets && !isWide) {
      return (
        <div className="relative flex h-full w-full flex-col items-center justify-center overflow-hidden rounded-3xl border border-white/25 bg-neutral-950/82 p-3 shadow-2xl backdrop-blur-2xl select-none">
          <div
            className={`relative aspect-square shrink-0 ${
              isSmall ? 'h-24 w-24' : 'h-40 w-40'
            } flex items-center justify-center rounded-[32px] border border-white/25 bg-gradient-to-b from-slate-900 to-neutral-950 shadow-inner`}
          >
            {/* Cerchio tratteggiato Tourbillon V2 */}
            <div className="pointer-events-none absolute inset-3 rounded-full border border-dashed border-sky-400/25" />
            <span className="absolute top-2 text-xs font-black text-white">12</span>
            <span className="absolute right-2.5 text-xs font-black text-white">3</span>
            <span className="absolute bottom-2 text-xs font-black text-white">6</span>
            <span className="absolute left-2.5 text-xs font-black text-white">9</span>

            <div
              ref={hourHandRef}
              className="pointer-events-none absolute flex h-full w-full items-center justify-center"
              style={{ willChange: 'transform' }}
            >
              <div className={`${isSmall ? 'h-7 -translate-y-3.5' : 'h-11 -translate-y-5.5'} w-1.5 rounded-full bg-white shadow-md`} />
            </div>
            <div
              ref={minuteHandRef}
              className="pointer-events-none absolute flex h-full w-full items-center justify-center"
              style={{ willChange: 'transform' }}
            >
              <div className={`${isSmall ? 'h-9 -translate-y-4.5' : 'h-14 -translate-y-7'} w-1 rounded-full bg-sky-300 shadow-sm`} />
            </div>
            <div
              ref={secondHandRef}
              className="pointer-events-none absolute flex h-full w-full items-center justify-center"
              style={{ willChange: 'transform' }}
            >
              <div className={`${isSmall ? 'h-10 -translate-y-5' : 'h-16 -translate-y-8'} w-0.5 rounded-full bg-[#f97316]`} />
            </div>
            <div className="z-10 h-2.5 w-2.5 rounded-full border border-neutral-950 bg-[#f97316] shadow" />
          </div>
          {!isSmall && (
            <span className="mt-2 font-mono text-[10px] font-bold uppercase tracking-widest text-sky-300">
              12·9·3·6 Chrono V2
            </span>
          )}
        </div>
      );
    }

    const timeLabel = time.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
    const dateLabel = time.toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric', month: 'short' });

    return (
      <div
        className={`relative w-full h-full flex ${
          isWide ? 'flex-row items-center justify-between px-4 gap-3' : 'flex-col items-center justify-center p-3'
        } rounded-3xl bg-neutral-900/75 backdrop-blur-2xl border border-white/20 shadow-2xl overflow-hidden select-none`}
      >
        {/* Dial Face sempre aspect-square (mai ovale in 2x1!) */}
        <div
          className={`relative aspect-square shrink-0 ${dialSize} rounded-full bg-neutral-950/85 border border-white/20 shadow-inner flex items-center justify-center`}
        >
          {[...Array(12)].map((_, i) => {
            const angle = i * 30;
            const isCardinal = i % 3 === 0;
            return (
              <div
                key={i}
                className="absolute w-full h-full flex justify-center pointer-events-none"
                style={{ transform: `rotate(${angle}deg)` }}
              >
                <div className={`rounded-full ${isCardinal ? 'w-1 h-2.5 bg-white' : 'w-0.5 h-1.5 bg-white/40'}`} />
              </div>
            );
          })}
          <div ref={hourHandRef} className="absolute w-full h-full flex justify-center items-center pointer-events-none" style={{ willChange: 'transform' }}>
            <div className={`w-1.5 ${isSmall || isWide ? 'h-7 -translate-y-3.5' : 'h-11 -translate-y-5.5'} bg-white rounded-full shadow-md`} />
          </div>
          <div ref={minuteHandRef} className="absolute w-full h-full flex justify-center items-center pointer-events-none" style={{ willChange: 'transform' }}>
            <div className={`w-1 ${isSmall || isWide ? 'h-9 -translate-y-4.5' : 'h-14 -translate-y-7'} bg-white/90 rounded-full shadow-sm`} />
          </div>
          <div ref={secondHandRef} className="absolute w-full h-full flex justify-center items-center pointer-events-none" style={{ willChange: 'transform' }}>
            <div className={`w-0.5 ${isSmall || isWide ? 'h-10 -translate-y-5' : 'h-16 -translate-y-8'} bg-amber-400 rounded-full`} />
          </div>
          <div className="absolute w-2.5 h-2.5 rounded-full bg-amber-400 border border-neutral-900 shadow-md z-10" />
        </div>

        {isWide && (
          <div className="flex flex-col items-end justify-center min-w-0 flex-1 text-right">
            <span className="text-2xl font-black font-mono tabular-nums text-white leading-none">{timeLabel}</span>
            <span className="text-xs font-semibold uppercase tracking-wider text-amber-300 mt-1 capitalize">{dateLabel}</span>
            <span className="text-[10px] font-mono uppercase tracking-widest text-white/45 mt-1">Svizzero · Continuo</span>
          </div>
        )}
        {!isSmall && !isWide && (
          <span className="text-[10px] font-mono uppercase tracking-widest text-white/55 mt-2">
            Svizzero · {dateLabel}
          </span>
        )}
      </div>
    );
  }

  // ───────────────────────── 2. BRAUN DIETER RAMS AW10 (#1.4: estetica opaca distinta) ─────────────────────────
  if (style === 'braun') {
    const isSmall = size === '1x1';
    const isWide = size === '2x1';
    const isNight = time.getHours() >= 19 || time.getHours() < 7;
    const dialSize = isSmall ? 'w-24 h-24' : isWide ? 'w-24 h-24' : 'w-40 h-40';

    return (
      <div
        className={`relative w-full h-full flex ${
          isWide ? 'flex-row items-center justify-between px-4 gap-3' : 'flex-col items-center justify-center p-3'
        } rounded-3xl backdrop-blur-2xl border shadow-2xl overflow-hidden select-none ${
          isNight
            ? 'bg-[#1a1b1e]/95 border-white/15 text-white'
            : 'bg-[#d8dadf]/92 border-white/60 text-neutral-900'
        }`}
      >
        <div
          className={`relative aspect-square shrink-0 ${dialSize} rounded-full border-2 flex items-center justify-center shadow-inner ${
            isNight
              ? 'bg-[#111214] border-neutral-700'
              : 'bg-[#f4f4f6] border-neutral-300'
          }`}
        >
          {[...Array(12)].map((_, i) => (
            <div
              key={i}
              className="absolute w-full h-full flex justify-center pointer-events-none"
              style={{ transform: `rotate(${i * 30}deg)` }}
            >
              <div className={`${i % 3 === 0 ? 'w-1 h-2.5' : 'w-0.5 h-1.5'} ${isNight ? 'bg-white' : 'bg-neutral-900'}`} />
            </div>
          ))}
          <div className="absolute top-6 pointer-events-none">
            <span className={`font-sans font-extrabold text-[8px] tracking-widest uppercase ${isNight ? 'text-white/90' : 'text-neutral-900'}`}>
              BRAUN
            </span>
          </div>
          <div ref={hourHandRef} className="absolute w-full h-full flex justify-center items-center pointer-events-none" style={{ willChange: 'transform' }}>
            <div className={`w-1.5 ${isSmall || isWide ? 'h-7 -translate-y-3.5' : 'h-10 -translate-y-5'} rounded-xs ${isNight ? 'bg-white' : 'bg-neutral-900'}`} />
          </div>
          <div ref={minuteHandRef} className="absolute w-full h-full flex justify-center items-center pointer-events-none" style={{ willChange: 'transform' }}>
            <div className={`w-1 ${isSmall || isWide ? 'h-9 -translate-y-4.5' : 'h-14 -translate-y-7'} rounded-xs ${isNight ? 'bg-white/90' : 'bg-neutral-800'}`} />
          </div>
          <div ref={secondHandRef} className="absolute w-full h-full flex justify-center items-center pointer-events-none" style={{ willChange: 'transform' }}>
            <div className={`w-0.5 ${isSmall || isWide ? 'h-10 -translate-y-5' : 'h-16 -translate-y-8'} bg-[#EAB308] rounded-full`} />
          </div>
          <div className="absolute w-2.5 h-2.5 rounded-full bg-[#EAB308] border border-neutral-900 z-10" />
        </div>

        {isWide && (
          <div className="flex flex-col items-end justify-center flex-1 text-right">
            <span className="text-xs font-extrabold tracking-widest uppercase">BRAUN AW10</span>
            <span className="text-[10px] font-mono opacity-65 mt-0.5">DIETER RAMS · QUARTZ</span>
          </div>
        )}
        {!isSmall && !isWide && (
          <span className="text-[10px] font-mono uppercase tracking-widest opacity-70 mt-2">
            Braun AW10 • {isNight ? 'Night' : 'Day'}
          </span>
        )}
      </div>
    );
  }

  // ───────────────────────── 3. MONDAINE SBB CFF FFS (#1.5: quadrante bianco ferroviario + paletta rossa animata!) ─────────────────────────
  if (style === 'mondaine') {
    const isSmall = size === '1x1';
    const isWide = size === '2x1';
    const dialSize = isSmall ? 'w-24 h-24' : isWide ? 'w-24 h-24' : 'w-40 h-40';

    return (
      <div
        className={`relative w-full h-full flex ${
          isWide ? 'flex-row items-center justify-between px-4 gap-3' : 'flex-col items-center justify-center p-3'
        } rounded-3xl bg-[#f1f5f9]/95 backdrop-blur-2xl border border-white/80 shadow-2xl overflow-hidden text-neutral-900 select-none`}
      >
        <div
          className={`relative aspect-square shrink-0 ${dialSize} rounded-full bg-white border-2 border-neutral-300 shadow-inner flex items-center justify-center`}
        >
          {[...Array(12)].map((_, i) => (
            <div
              key={i}
              className="absolute w-full h-full flex justify-center pointer-events-none"
              style={{ transform: `rotate(${i * 30}deg)` }}
            >
              <div className={`${i % 3 === 0 ? 'w-1.5 h-3' : 'w-1 h-2'} bg-neutral-950 rounded-[1px]`} />
            </div>
          ))}
          <div className="absolute top-6 flex flex-col items-center pointer-events-none">
            <span className="font-sans font-black text-[7px] tracking-widest text-neutral-950 uppercase">MONDAINE</span>
            <span className="font-sans text-[5px] tracking-wider text-neutral-500 uppercase">SBB CFF FFS</span>
          </div>
          <div ref={hourHandRef} className="absolute w-full h-full flex justify-center items-center pointer-events-none" style={{ willChange: 'transform' }}>
            <div className={`w-2 ${isSmall || isWide ? 'h-7 -translate-y-3.5' : 'h-10 -translate-y-5'} bg-neutral-950 rounded-[1px]`} />
          </div>
          <div ref={minuteHandRef} className="absolute w-full h-full flex justify-center items-center pointer-events-none" style={{ willChange: 'transform' }}>
            <div className={`w-1.5 ${isSmall || isWide ? 'h-9 -translate-y-4.5' : 'h-14 -translate-y-7'} bg-neutral-950 rounded-[1px]`} />
          </div>
          <div ref={secondHandRef} className="absolute w-full h-full flex justify-center items-center pointer-events-none" style={{ willChange: 'transform' }}>
            <div className={`w-0.5 ${isSmall || isWide ? 'h-10 -translate-y-5' : 'h-15 -translate-y-7.5'} bg-[#DC2626]`} />
            <div className={`absolute ${isSmall || isWide ? 'w-2.5 h-2.5 -translate-y-8' : 'w-3.5 h-3.5 -translate-y-12'} rounded-full bg-[#DC2626] shadow-sm`} />
          </div>
          <div className="absolute w-2 h-2 rounded-full bg-[#DC2626] border border-white z-10" />
        </div>

        {isWide && (
          <div className="flex flex-col items-end justify-center flex-1 text-right">
            <span className="text-xs font-black tracking-widest text-neutral-900 uppercase">MONDAINE SBB</span>
            <span className="text-[10px] font-mono text-red-600 font-bold mt-0.5">SWISS RAILWAYS</span>
          </div>
        )}
        {!isSmall && !isWide && (
          <span className="text-[10px] font-mono uppercase tracking-widest text-red-600 font-bold mt-2">
            Mondaine • SBB CFF FFS
          </span>
        )}
      </div>
    );
  }

  // ───────────────────────── 4. DIGITAL FLIP CLOCK (#1.2: 1x1 nitido + 2x2 ben bilanciato) ─────────────────────────
  if (style === 'digital_flip') {
    const hours = time.getHours().toString().padStart(2, '0');
    const minutes = time.getMinutes().toString().padStart(2, '0');
    const seconds = time.getSeconds().toString().padStart(2, '0');

    if (size === '1x1') {
      const compactDate = time
        .toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric', month: 'short' })
        .toUpperCase();
      return (
        <div className="relative w-full h-full flex flex-col items-center justify-between p-2.5 rounded-3xl bg-neutral-900/85 backdrop-blur-2xl border border-white/22 shadow-2xl overflow-hidden text-white select-none">
          <span className="text-[9.5px] font-bold tracking-wider text-amber-300 truncate max-w-full">{compactDate}</span>
          <div className="flex items-center justify-center gap-1 my-auto">
            <div className="relative flex items-center justify-center w-12 h-14 rounded-xl bg-neutral-950 border border-white/20 font-mono text-2xl font-black tabular-nums text-white shadow-lg">
              <span>{hours}</span>
              <div className="absolute inset-x-0 top-1/2 h-[1px] bg-black/85" />
            </div>
            <span className="text-lg font-black text-amber-400">:</span>
            <div className="relative flex items-center justify-center w-12 h-14 rounded-xl bg-neutral-950 border border-white/20 font-mono text-2xl font-black tabular-nums text-white shadow-lg">
              <span>{minutes}</span>
              <div className="absolute inset-x-0 top-1/2 h-[1px] bg-black/85" />
            </div>
          </div>
          <span className="text-[9.5px] font-mono text-white/55 tabular-nums">:{seconds} · ROMA</span>
        </div>
      );
    }

    if (size === '1x2') {
      const compactDate = time
        .toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric', month: 'short' })
        .toUpperCase();

      return (
        <div className="relative w-full h-full flex flex-col justify-between p-3 rounded-3xl bg-neutral-900/80 backdrop-blur-2xl border border-white/20 shadow-2xl overflow-hidden text-white select-none [contain:layout_paint]">
          <div className="flex items-center justify-center border-b border-white/10 pb-1 text-[10px] text-white/70 font-semibold tracking-wider min-w-0">
            <span className="truncate">{compactDate}</span>
          </div>

          {/* Vertical Flip Cards Container */}
          <div className="flex flex-col items-center justify-center gap-1.5 my-auto w-full">
            {/* Hours Card */}
            <div className="relative flex flex-col items-center justify-center w-full max-w-[92px] h-12 sm:h-14 rounded-2xl bg-neutral-950 border border-white/15 shadow-xl overflow-hidden font-mono text-2xl sm:text-3xl font-extrabold tabular-nums text-white">
              <span>{hours}</span>
              <div className="absolute inset-x-0 top-1/2 h-[1px] bg-black/80 shadow-xs" />
            </div>

            {/* Minutes Card */}
            <div className="relative flex flex-col items-center justify-center w-full max-w-[92px] h-12 sm:h-14 rounded-2xl bg-neutral-950 border border-white/15 shadow-xl overflow-hidden font-mono text-2xl sm:text-3xl font-extrabold tabular-nums text-white">
              <span>{minutes}</span>
              <div className="absolute inset-x-0 top-1/2 h-[1px] bg-black/80 shadow-xs" />
            </div>

            {/* Seconds Pill */}
            <span className="px-2 py-0.5 rounded-full bg-neutral-950/90 border border-white/10 font-mono text-[11px] font-bold tabular-nums text-amber-400">
              :{seconds}
            </span>
          </div>

          <div className="flex items-center justify-center text-[10px] text-white/45 pt-1 border-t border-white/5 font-mono min-w-0">
            <span className="truncate">ROMA · GMT+1</span>
          </div>
        </div>
      );
    }

    const dayName = time.toLocaleDateString('it-IT', { weekday: 'long' }).toUpperCase();
    const dateStr = time.toLocaleDateString('it-IT', { day: 'numeric', month: 'long', year: 'numeric' }).toUpperCase();

    return (
      <div className="relative w-full h-full flex flex-col justify-between p-3.5 rounded-3xl bg-neutral-900/80 backdrop-blur-2xl border border-white/20 shadow-2xl overflow-hidden text-white select-none [contain:layout_paint]">
        <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-1.5 text-xs text-white/60 font-semibold tracking-wider min-w-0">
          <span className="truncate">{dayName}</span>
          <span className="text-amber-400 font-mono truncate shrink-0">{dateStr}</span>
        </div>

        {/* Flip Cards Container */}
        <div className="flex items-center justify-center gap-2 my-auto py-1">
          {/* Hours Card */}
          <div className="relative flex flex-col items-center justify-center w-16 sm:w-20 h-16 sm:h-18 rounded-2xl bg-neutral-950 border border-white/15 shadow-xl overflow-hidden font-mono text-3xl sm:text-4xl font-extrabold tabular-nums text-white">
            <span>{hours}</span>
            <div className="absolute inset-x-0 top-1/2 h-[1px] bg-black/80 shadow-xs" />
          </div>

          <span className="text-2xl font-bold text-amber-400 animate-pulse">:</span>

          {/* Minutes Card */}
          <div className="relative flex flex-col items-center justify-center w-16 sm:w-20 h-16 sm:h-18 rounded-2xl bg-neutral-950 border border-white/15 shadow-xl overflow-hidden font-mono text-3xl sm:text-4xl font-extrabold tabular-nums text-white">
            <span>{minutes}</span>
            <div className="absolute inset-x-0 top-1/2 h-[1px] bg-black/80 shadow-xs" />
          </div>

          <span className="text-2xl font-bold text-amber-400 animate-pulse">:</span>

          {/* Seconds Card */}
          <div className="relative flex flex-col items-center justify-center w-12 sm:w-14 h-16 sm:h-18 rounded-2xl bg-neutral-950 border border-white/15 shadow-xl overflow-hidden font-mono text-xl sm:text-2xl font-extrabold tabular-nums text-amber-400">
            <span>{seconds}</span>
            <div className="absolute inset-x-0 top-1/2 h-[1px] bg-black/80 shadow-xs" />
          </div>
        </div>

        <div className="flex justify-between items-center gap-2 text-[10px] text-white/40 pt-1 border-t border-white/5 font-mono min-w-0">
          <span className="truncate">PALETTE FLIP CLOCK</span>
          <span className="truncate shrink-0">FUSO: ROMA (GMT+1)</span>
        </div>
      </div>
    );
  }

  // ───────────────────────── 5. WORLD CLOCK (#1.3: zero clipping su 1x1 / 2x1 / 2x2) ─────────────────────────
  const cities = [
    { name: 'Roma', timezone: 'Europe/Rome', offset: '+0h' },
    { name: 'New York', timezone: 'America/New_York', offset: '-6h' },
    { name: 'Tokyo', timezone: 'Asia/Tokyo', offset: '+7h' },
    { name: 'Londra', timezone: 'Europe/London', offset: '-1h' },
  ];
  const visibleCities = size === '1x1' || size === '2x1' ? cities.slice(0, 2) : cities;

  return (
    <div className="relative w-full h-full flex flex-col justify-between p-3 rounded-3xl bg-neutral-900/78 backdrop-blur-2xl border border-white/20 shadow-2xl overflow-hidden text-white select-none">
      <div className="flex items-center justify-between border-b border-white/10 pb-1 gap-1 min-w-0">
        <span className="text-[11px] font-semibold text-white/90 flex items-center gap-1 truncate">
          <Globe size={12} className="text-sky-400 shrink-0" />
          <span className="truncate">{size === '1x1' ? 'Fusi' : 'Orologio Mondiale'}</span>
        </span>
        {size !== '1x1' && <span className="text-[9.5px] text-white/50 font-mono shrink-0">UTC Sync</span>}
      </div>

      <div className={`grid ${size === '1x1' ? 'grid-cols-1 gap-1.5' : 'grid-cols-2 gap-2'} my-auto py-1 min-h-0`}>
        {visibleCities.map((c) => {
          const cityTime = new Date(time.toLocaleString('en-US', { timeZone: c.timezone }));
          const hours = cityTime.getHours();
          const isDay = hours >= 6 && hours < 18;
          const formatted = cityTime.toLocaleTimeString('it-IT', {
            hour: '2-digit',
            minute: '2-digit',
          });

          return (
            <div
              key={c.name}
              className="flex items-center justify-between gap-1.5 p-2 rounded-2xl bg-white/5 border border-white/10 min-w-0"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1 text-[10.5px] font-semibold text-white/90 min-w-0">
                  {isDay ? <Sun size={10} className="text-amber-400 shrink-0" /> : <Moon size={10} className="text-indigo-300 shrink-0" />}
                  <span className="truncate">{c.name}</span>
                </div>
                {size !== '1x1' && <span className="text-[9px] text-white/40 font-mono">{c.offset}</span>}
              </div>
              <span className="text-xs sm:text-sm font-bold font-mono tabular-nums text-white shrink-0">{formatted}</span>
            </div>
          );
        })}
      </div>

      {size !== '1x1' && (
        <div className="flex justify-between items-center text-[9.5px] text-white/40 pt-1 border-t border-white/5 font-mono">
          <span>{visibleCities.length} FUSI ORARI</span>
          <span>TEMPO REALE</span>
        </div>
      )}
    </div>
  );
});

ClockWidget.displayName = 'ClockWidget';
export default ClockWidget;
