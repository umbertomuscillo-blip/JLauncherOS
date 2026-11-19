import { type FC } from 'react';
import type { WeatherReport, WidgetSize } from '~types';
import { useLauncherState } from '@/context/LauncherStateContext';
import { getMessages, type LaunchMeLang } from '@/i18n/launchmeLocale';

interface WeatherStyleProps {
  report: WeatherReport;
  size?: WidgetSize;
}

export const HorizonWeather: FC<WeatherStyleProps> = ({ report }) => {
  const { theme } = useLauncherState();
  const lang: LaunchMeLang = (theme.language as LaunchMeLang) || 'it';
  const msg = getMessages(lang);
  const { current } = report;
  const isDay = current.isDay;

  const hours = new Date().getHours();
  const timeOfDay =
    hours >= 5 && hours < 12
      ? msg.timeOfDay.morning
      : hours >= 12 && hours < 18
      ? msg.timeOfDay.afternoon
      : hours >= 18 && hours < 22
      ? msg.timeOfDay.evening
      : msg.timeOfDay.night;

  return (
    <div className="relative w-full h-full flex flex-col justify-between p-4 rounded-3xl bg-neutral-950/68 backdrop-blur-2xl border border-white/18 shadow-2xl overflow-hidden text-white select-none">
      <div
        className={`absolute inset-0 pointer-events-none transition-colors duration-700 ${
          isDay
            ? 'bg-gradient-to-b from-sky-500/18 via-amber-500/10 to-transparent'
            : 'bg-gradient-to-b from-rose-950/25 via-indigo-950/20 to-black/45'
        }`}
      />

      {/* Clean Top Header */}
      <div className="relative z-10 flex items-start justify-between w-full">
        <div>
          <h3 className="text-sm font-bold text-white tracking-tight">{timeOfDay}</h3>
          <p className="text-xs text-white/65 mt-0.5">{current.weatherDescription}</p>
        </div>

        <span className="text-xl font-bold text-white tracking-tight tabular-nums">
          {Math.round(current.temperature)}°
        </span>
      </div>

      {/* Sinking Glowing Sun + Translucent Rounded Hill Curve */}
      <div className="relative w-full h-24 mt-auto flex items-end justify-center pointer-events-none">
        <div
          className="absolute bottom-6 right-5 w-12 h-12 rounded-full"
          style={{
            background: isDay
              ? 'radial-gradient(circle at 40% 35%, #fb923c 0%, #ef4444 58%, #dc2626 100%)'
              : 'radial-gradient(circle at 35% 35%, #e2e8f0 0%, #94a3b8 60%, #475569 100%)',
            boxShadow: isDay
              ? '0 0 28px rgba(239, 68, 68, 0.72)'
              : '0 0 20px rgba(148, 163, 184, 0.45)',
          }}
        />
        <svg
          viewBox="0 0 320 90"
          className="relative z-10 w-[112%] -mx-[6%] -mb-4 h-24 overflow-visible"
          preserveAspectRatio="none"
        >
          <path
            d="M 0,46 Q 145,-4 320,62 L 320,90 L 0,90 Z"
            fill="rgba(255,255,255,0.08)"
            stroke="rgba(255,255,255,0.18)"
            strokeWidth="1"
          />
        </svg>
      </div>
    </div>
  );
};
