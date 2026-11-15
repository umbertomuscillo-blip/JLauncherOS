import { type FC } from 'react';
import type { WeatherReport, WidgetSize } from '~types';
import { WeatherIconView } from './WeatherIconView';
import { MapPin } from 'lucide-react';

interface WeatherStyleProps {
  report: WeatherReport;
  size?: WidgetSize;
}

export const CompactWeather: FC<WeatherStyleProps> = ({ report }) => {
  const { current, cityName } = report;

  return (
    <div className="relative w-full h-full flex items-center justify-between p-4 rounded-3xl bg-neutral-950/80 backdrop-blur-2xl border border-white/20 shadow-2xl overflow-hidden text-white select-none group">
      {/* Dynamic atmospheric subtle glow */}
      <div className="absolute inset-0 bg-gradient-to-r from-sky-500/10 via-transparent to-amber-500/10 pointer-events-none" />

      <div className="relative z-10 flex items-center gap-3">
        <div className="p-2.5 rounded-2xl bg-white/10 backdrop-blur-xl border border-white/15 flex items-center justify-center shadow-lg group-hover:scale-105 transition-transform duration-300">
          <WeatherIconView iconName={current.weatherIcon} size={28} />
        </div>
        <div className="flex flex-col">
          <div className="flex items-center gap-1 text-[11px] text-white/60">
            <MapPin size={11} className="text-amber-400" />
            <span className="truncate max-w-[110px] font-semibold">{cityName.split(',')[0]}</span>
          </div>
          <span className="text-[13px] font-bold text-white/95 leading-snug truncate">
            {current.weatherDescription}
          </span>
          <span className="text-[10px] text-white/50 font-mono">
            Percepiti {Math.round(current.apparentTemperature)}°
          </span>
        </div>
      </div>

      <div className="relative z-10 flex flex-col items-end">
        <span className="text-3xl font-black text-white tracking-tighter drop-shadow-sm">
          {Math.round(current.temperature)}°
        </span>
        <div className="flex gap-1.5 text-[10px] text-white/70 font-mono mt-0.5">
          <span className="text-amber-300 font-semibold">▲ {Math.round(current.high)}°</span>
          <span className="text-sky-300 font-semibold">▼ {Math.round(current.low)}°</span>
        </div>
      </div>
    </div>
  );
};
