import { type FC } from 'react';
import { Sunrise, Sunset, Droplets, Wind, CloudRain } from 'lucide-react';
import type { WeatherReport, WidgetSize } from '~types';
import { useLauncherState } from '@/context/LauncherStateContext';
import { getMessages, type LaunchMeLang } from '@/i18n/launchmeLocale';
import { WeatherIconView } from './WeatherIconView';

interface WeatherStyleProps {
  report: WeatherReport;
  size?: WidgetSize;
}

export const ForecastWeather: FC<WeatherStyleProps> = ({ report }) => {
  const { theme } = useLauncherState();
  const lang: LaunchMeLang = (theme.language as LaunchMeLang) || 'it';
  const msg = getMessages(lang);
  const { current, daily, hourly, cityName } = report;
  const days = daily.slice(0, 7);
  const precipChance = hourly[0]?.precipitationProbability ?? 0;

  // Calcolo del range con scarto grigio ±3°C ai lati + posizione solare reale (#11)
  const rawMin = Math.min(...days.map((d) => d.tempMin));
  const rawMax = Math.max(...days.map((d) => d.tempMax));
  const globalMin = rawMin - 3;
  const globalMax = rawMax + 3;
  const totalRange = Math.max(1, globalMax - globalMin);

  const parseMins = (hhmm: string | undefined, fallback: number) => {
    if (!hhmm || !hhmm.includes(':')) return fallback;
    const [h, m] = hhmm.split(':').map(Number);
    return Number.isFinite(h) && Number.isFinite(m) ? h! * 60 + m! : fallback;
  };
  const nowDate = new Date();
  const nowMins = nowDate.getHours() * 60 + nowDate.getMinutes();
  const riseMins = parseMins(daily[0]?.sunrise, 6 * 60 + 50);
  const setMins = parseMins(daily[0]?.sunset, 16 * 60 + 45);
  const sunT = Math.min(1, Math.max(0, (nowMins - riseMins) / Math.max(1, setMins - riseMins)));
  const sunX = 10 + sunT * 180;
  const sunY = Math.pow(1 - sunT, 2) * 26 + 2 * (1 - sunT) * sunT * 3 + Math.pow(sunT, 2) * 26;

  return (
    <div className="relative w-full h-full flex flex-col justify-between p-3.5 rounded-3xl bg-neutral-950/68 backdrop-blur-2xl border border-white/18 shadow-2xl overflow-hidden text-white select-none">
      {/* Subtle diagonal caustic */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'linear-gradient(125deg, rgba(255,255,255,0.08) 0%, transparent 45%, rgba(251,146,60,0.09) 100%)',
        }}
      />

      {/* Current Header */}
      <div className="relative z-10 flex items-center justify-between gap-2 min-w-0">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <span className="shrink-0">
            <WeatherIconView iconName={current.weatherIcon} size={18} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline gap-1 min-w-0">
              <span className="text-xs sm:text-sm font-bold text-white truncate">
                {current.weatherDescription}
              </span>
              <span className="text-xs sm:text-sm font-black text-white tabular-nums shrink-0">
                {Math.round(current.temperature)}°
              </span>
            </div>
            <p className="text-[10px] text-white/60 truncate">
              {cityName.split(',')[0] || msg.defaultCity}
            </p>
          </div>
        </div>
        <span className="hidden sm:inline text-[10px] text-white/65 font-medium tabular-nums shrink-0">
          {msg.highShort}:{Math.round(current.high)}° {msg.lowShort}:{Math.round(current.low)}°
        </span>
      </div>

      {/* Sunrise / Sunset Solar Arc & Metric Pills */}
      <div className="relative z-10 flex flex-col gap-1.5 my-1 min-w-0">
        <div className="flex items-center gap-1.5 text-[9.5px] sm:text-[10px] text-white/75 px-2 py-1 rounded-xl bg-white/[0.06] border border-white/10 min-w-0 overflow-hidden">
          <span className="flex items-center gap-1 tabular-nums shrink-0">
            <Sunrise size={10} className="text-amber-300" />
            {daily[0]?.sunrise || '07:15'}
          </span>
          <svg viewBox="0 0 200 30" className="flex-1 min-w-[24px] h-6 overflow-visible">
            <line x1="6" y1="26" x2="194" y2="26" stroke="rgba(255,255,255,0.16)" strokeDasharray="3 3" />
            <path d="M 10 26 Q 100 3 190 26" fill="none" stroke="rgba(251,191,36,0.28)" strokeWidth="2" />
            <path
              d="M 10 26 Q 100 3 190 26"
              fill="none"
              stroke="#fbbf24"
              strokeWidth="2.2"
              strokeDasharray="200"
              strokeDashoffset={Math.round(200 * (1 - sunT))}
            />
            <circle cx={sunX} cy={sunY} r="4" fill="#fbbf24" stroke="#ffffff" strokeWidth="1" />
          </svg>
          <span className="flex items-center gap-1 tabular-nums shrink-0">
            <Sunset size={10} className="text-orange-400" />
            {daily[0]?.sunset || '18:10'}
          </span>
        </div>

        <div className="grid grid-cols-3 gap-1 text-[9.5px] sm:text-[10px] font-medium">
          <div className="flex items-center justify-center gap-0.5 py-1 px-1 rounded-xl bg-white/[0.06] border border-white/10 text-sky-200 tabular-nums truncate">
            <Droplets size={10} className="text-sky-400 shrink-0" />
            <span className="truncate">{Math.round(current.humidity)}%</span>
          </div>
          <div className="flex items-center justify-center gap-0.5 py-1 px-1 rounded-xl bg-white/[0.06] border border-white/10 text-white/85 tabular-nums truncate">
            <Wind size={10} className="text-white/65 shrink-0" />
            <span className="truncate">{Math.round(current.windSpeed)}km</span>
          </div>
          <div className="flex items-center justify-center gap-0.5 py-1 px-1 rounded-xl bg-white/[0.06] border border-white/10 text-cyan-200 tabular-nums truncate">
            <CloudRain size={10} className="text-cyan-400 shrink-0" />
            <span className="truncate">{Math.round(precipChance)}%</span>
          </div>
        </div>
      </div>

      {/* Forecast rows with proportional min/max gradient bars */}
      <div className="relative z-10 flex flex-col gap-1 pt-0.5">
        {days.map((d, index) => {
          const isToday = index === 0;
          const leftPercent = Math.max(0, ((d.tempMin - globalMin) / totalRange) * 100);
          const barWidthPercent = Math.max(15, ((d.tempMax - d.tempMin) / totalRange) * 100);
          const currentPointPercent = isToday
            ? Math.min(100, Math.max(0, ((current.temperature - globalMin) / totalRange) * 100))
            : null;

          return (
            <div key={d.date} className="flex items-center gap-2 text-[11px]">
              <span className={`w-8 truncate ${isToday ? 'text-white font-bold' : 'text-white/70 font-medium'}`}>
                {isToday ? msg.today : d.dayName.slice(0, 3)}
              </span>

              <div className="w-4 flex justify-center shrink-0">
                <WeatherIconView iconName={d.weatherIcon} size={13} />
              </div>

              <span className="w-6 text-right tabular-nums text-[10px] text-white/55 shrink-0">
                {Math.round(d.tempMin)}°
              </span>

              <div className="flex-1 h-1.5 bg-white/10 rounded-full relative overflow-visible">
                <div
                  className="absolute h-full rounded-full bg-gradient-to-r from-sky-400 via-amber-300 to-orange-500"
                  style={{
                    left: `${leftPercent}%`,
                    width: `${barWidthPercent}%`,
                  }}
                />
                {currentPointPercent !== null && (
                  <div
                    className="absolute -top-[2px] w-2.5 h-2.5 rounded-full bg-white ring-2 ring-neutral-950 shadow-[0_0_6px_rgba(255,255,255,0.95)] z-10"
                    style={{ left: `calc(${currentPointPercent}% - 5px)` }}
                  />
                )}
              </div>

              <span className="w-6 text-left tabular-nums text-[10px] text-white/90 font-semibold shrink-0">
                {Math.round(d.tempMax)}°
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};
