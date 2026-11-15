import { type FC } from 'react';
import type { WeatherReport, WidgetSize } from '~types';
import { WeatherIconView } from './WeatherIconView';

interface WeatherStyleProps {
  report: WeatherReport;
  size?: WidgetSize;
}

export const ForecastWeather: FC<WeatherStyleProps> = ({ report }) => {
  const { current, daily, cityName } = report;
  const days = daily.slice(0, 5);

  // Calcolo del range globale min/max settimanale per le barre proporzionali
  const globalMin = Math.min(...days.map((d) => d.tempMin));
  const globalMax = Math.max(...days.map((d) => d.tempMax));
  const totalRange = Math.max(1, globalMax - globalMin);

  return (
    <div className="relative w-full h-full flex flex-col justify-between p-3.5 rounded-3xl bg-neutral-950/80 backdrop-blur-2xl border border-white/20 shadow-2xl overflow-hidden text-white select-none">
      {/* Current Header */}
      <div className="relative z-10 flex items-center justify-between border-b border-white/10 pb-2">
        <div className="flex items-center gap-2.5">
          <WeatherIconView iconName={current.weatherIcon} size={22} />
          <div>
            <h4 className="text-xs font-bold text-white truncate max-w-[120px]">
              {cityName.split(',')[0]}
            </h4>
            <p className="text-[10px] text-white/60 truncate">{current.weatherDescription}</p>
          </div>
        </div>
        <div className="text-right flex items-baseline gap-1.5">
          <span className="text-2xl font-black text-white tracking-tight">{Math.round(current.temperature)}°</span>
          <span className="text-[10px] text-amber-300/80 font-mono">
            H:{Math.round(current.high)}° L:{Math.round(current.low)}°
          </span>
        </div>
      </div>

      {/* Forecast list with Temperature Range Gradient Bars (Comp-accurate) */}
      <div className="relative z-10 flex flex-col gap-1.5 py-1">
        {days.map((d, index) => {
          const isToday = index === 0;
          const leftPercent = Math.max(0, ((d.tempMin - globalMin) / totalRange) * 100);
          const barWidthPercent = Math.max(15, ((d.tempMax - d.tempMin) / totalRange) * 100);
          const currentPointPercent = isToday
            ? Math.min(100, Math.max(0, ((current.temperature - globalMin) / totalRange) * 100))
            : null;

          return (
            <div key={d.date} className="flex items-center gap-2 text-xs">
              {/* Day name */}
              <span className={`w-8 font-medium text-[11px] ${isToday ? 'text-white font-bold' : 'text-white/70'}`}>
                {isToday ? 'Oggi' : d.dayName.slice(0, 3)}
              </span>

              {/* Weather Icon */}
              <div className="w-5 flex justify-center shrink-0">
                <WeatherIconView iconName={d.weatherIcon} size={15} />
              </div>

              {/* Min temperature */}
              <span className="w-6 text-right font-mono text-[10px] text-sky-300/80 shrink-0">
                {Math.round(d.tempMin)}°
              </span>

              {/* Temperature Range Gradient Bar */}
              <div className="flex-1 h-1.5 bg-white/10 rounded-full relative overflow-visible">
                <div
                  className="absolute h-full rounded-full bg-gradient-to-r from-sky-400 via-amber-300 to-orange-500 shadow-sm"
                  style={{
                    left: `${leftPercent}%`,
                    width: `${barWidthPercent}%`,
                  }}
                />
                {/* Luminous indicator dot for current temperature if today */}
                {currentPointPercent !== null && (
                  <div
                    className="absolute -top-0.5 w-2.5 h-2.5 rounded-full bg-white border border-neutral-900 shadow-[0_0_6px_rgba(255,255,255,0.9)] z-10"
                    style={{ left: `calc(${currentPointPercent}% - 5px)` }}
                  />
                )}
              </div>

              {/* Max temperature */}
              <span className="w-6 text-left font-mono text-[10px] text-amber-300/90 font-semibold shrink-0">
                {Math.round(d.tempMax)}°
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};
