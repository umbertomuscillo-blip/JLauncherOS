import { type FC } from 'react';
import type { WeatherReport, WidgetSize } from '~types';
import { WeatherIconView } from './WeatherIconView';

interface WeatherStyleProps {
  report: WeatherReport;
  size?: WidgetSize;
}

export const BoldWeather: FC<WeatherStyleProps> = ({ report }) => {
  const { current, cityName } = report;

  return (
    <div className="relative w-full h-full flex flex-col justify-between p-4 rounded-3xl bg-neutral-950/80 backdrop-blur-2xl border border-white/20 shadow-2xl overflow-hidden text-white select-none group">
      {/* Dynamic atmospheric subtle gradient */}
      <div className="absolute inset-0 bg-gradient-to-br from-amber-500/10 via-transparent to-sky-600/15 pointer-events-none" />

      {/* Editorial Statement Header (Comp-accurate: 69° now in / City feels 69°) */}
      <div className="relative z-10 flex flex-col gap-0.5">
        <div className="flex items-baseline gap-2 leading-none">
          <span className="text-4xl sm:text-5xl font-black tracking-tighter text-white drop-shadow-md">
            {Math.round(current.temperature)}°
          </span>
          <span className="text-xl sm:text-2xl font-light text-white/70 tracking-tight">
            ora a
          </span>
        </div>
        <p className="text-lg sm:text-xl font-bold tracking-tight text-white/95 truncate mt-1">
          {cityName.split(',')[0]}{' '}
          <span className="text-xs sm:text-sm font-normal text-white/60">
            percepiti {Math.round(current.apparentTemperature)}°
          </span>
        </p>
      </div>

      {/* Weather glyph & condition text */}
      <div className="relative z-10 flex items-center justify-between mt-auto pt-2 border-t border-white/10">
        <div className="flex items-center gap-2.5">
          <WeatherIconView iconName={current.weatherIcon} size={26} />
          <span className="text-base font-bold text-white tracking-tight">
            {current.weatherDescription}
          </span>
        </div>

        <div className="flex items-center gap-2 text-[10px] text-white/70 font-mono">
          <span className="text-amber-300 font-semibold">▲ {Math.round(current.high)}°</span>
          <span className="text-sky-300 font-semibold">▼ {Math.round(current.low)}°</span>
        </div>
      </div>
    </div>
  );
};
