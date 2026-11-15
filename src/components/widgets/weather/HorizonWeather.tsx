import { type FC } from 'react';
import type { WeatherReport, WidgetSize } from '~types';
import { WeatherIconView } from './WeatherIconView';

interface WeatherStyleProps {
  report: WeatherReport;
  size?: WidgetSize;
}

export const HorizonWeather: FC<WeatherStyleProps> = ({ report }) => {
  const { current, cityName } = report;
  const isDay = current.isDay;

  // Determina la fase del giorno
  const now = new Date();
  const hours = now.getHours();
  const timeOfDay =
    hours >= 5 && hours < 12
      ? 'Mattina'
      : hours >= 12 && hours < 18
      ? 'Pomeriggio'
      : hours >= 18 && hours < 22
      ? 'Sera'
      : 'Notte';

  return (
    <div className="relative w-full h-full flex flex-col justify-between p-4 rounded-3xl bg-neutral-950/80 backdrop-blur-2xl border border-white/20 shadow-2xl overflow-hidden text-white select-none">
      {/* Dynamic atmospheric sunset/twilight gradient */}
      <div
        className={`absolute inset-0 pointer-events-none transition-colors duration-1000 ${
          isDay
            ? 'bg-gradient-to-b from-sky-500/20 via-amber-500/10 to-transparent'
            : 'bg-gradient-to-b from-rose-950/30 via-indigo-950/20 to-black/40'
        }`}
      />

      {/* Top Header: Phase of day + Condition + Temperature */}
      <div className="relative z-10 flex items-start justify-between w-full">
        <div>
          <h3 className="text-sm font-bold text-white tracking-tight">{timeOfDay}</h3>
          <p className="text-xs text-white/70 flex items-center gap-1.5 mt-0.5">
            <WeatherIconView iconName={current.weatherIcon} size={14} />
            <span>{current.weatherDescription}</span>
          </p>
        </div>

        <div className="text-right">
          <span className="text-3xl font-black text-white tracking-tighter drop-shadow-md">
            {Math.round(current.temperature)}°
          </span>
          <span className="text-[10px] text-white/50 block font-mono">
            {cityName.split(',')[0]}
          </span>
        </div>
      </div>

      {/* Modern Horizon Arc with 3D Glowing Celestial Sphere (Comp-accurate) */}
      <div className="relative z-10 w-full h-24 my-auto flex items-end justify-center overflow-visible">
        {/* SVG Curved Horizon Arc */}
        <svg
          viewBox="0 0 320 80"
          className="w-full h-full absolute inset-0 overflow-visible"
          preserveAspectRatio="none"
        >
          {/* Subtle glow underneath the curve */}
          <path
            d="M -10 75 Q 160 25, 330 75"
            fill="none"
            stroke="rgba(255, 120, 50, 0.25)"
            strokeWidth="5"
            className="filter blur-sm"
          />
          {/* Crisp horizon line */}
          <path
            d="M -10 75 Q 160 25, 330 75"
            fill="none"
            stroke="rgba(255, 255, 255, 0.35)"
            strokeWidth="1.5"
          />
        </svg>

        {/* 3D Glowing Sun or Moon Sphere traversing the horizon */}
        <div
          className="relative z-20 mb-2.5 transition-transform duration-700"
          style={{ transform: 'translateY(-2px)' }}
        >
          <div
            className={`w-12 h-12 rounded-full border shadow-2xl relative ${
              isDay
                ? 'border-amber-300/60 shadow-[0_0_32px_rgba(255,100,30,0.85)]'
                : 'border-cyan-200/50 shadow-[0_0_24px_rgba(34,211,238,0.55)]'
            }`}
            style={{
              background: isDay
                ? 'radial-gradient(circle at 35% 35%, #ffb703 0%, #fb8500 50%, #d90429 85%, #9d0208 100%)'
                : 'radial-gradient(circle at 35% 35%, #e2e8f0 0%, #94a3b8 60%, #475569 100%)',
            }}
          >
            {/* Luminous Specular Ring */}
            <div className="absolute inset-0 rounded-full bg-white/20 blur-[1px] mix-blend-overlay" />
          </div>
        </div>
      </div>

      {/* Footer stats: Low/High range */}
      <div className="relative z-10 flex items-center justify-between text-[11px] text-white/70 font-mono border-t border-white/10 pt-1.5">
        <span className="text-amber-300 font-semibold">Max {Math.round(current.high)}°</span>
        <span className="text-white/40">• Orizzonte Solare •</span>
        <span className="text-sky-300 font-semibold">Min {Math.round(current.low)}°</span>
      </div>
    </div>
  );
};
