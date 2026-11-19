import { useState, type FC } from 'react';
import type { WeatherReport, WidgetSize } from '~types';
import { useLauncherState } from '@/context/LauncherStateContext';
import { getMessages, type LaunchMeLang } from '@/i18n/launchmeLocale';
import { WeatherIconView } from './WeatherIconView';

interface WeatherStyleProps {
  report: WeatherReport;
  size?: WidgetSize;
}

type PastelPalette = 'pink' | 'yellow' | 'sky';

const PALETTES: Record<
  PastelPalette,
  { bg: string; text: string; muted: string; border: string }
> = {
  pink: {
    bg: 'bg-[#f5c2ff]/92',
    text: 'text-neutral-950',
    muted: 'text-neutral-900/65',
    border: 'border-white/55',
  },
  yellow: {
    bg: 'bg-[#fef08a]/94',
    text: 'text-neutral-950',
    muted: 'text-neutral-900/65',
    border: 'border-white/55',
  },
  sky: {
    bg: 'bg-[#5b82b8]/94',
    text: 'text-white',
    muted: 'text-white/75',
    border: 'border-white/35',
  },
};

export const PastelWeather: FC<WeatherStyleProps> = ({ report, size = '2x2' }) => {
  const { theme } = useLauncherState();
  const lang: LaunchMeLang = (theme.language as LaunchMeLang) || 'it';
  const msg = getMessages(lang);
  const [palette, setPalette] = useState<PastelPalette>('pink');

  const cyclePalette = (e: React.MouseEvent) => {
    e.stopPropagation();
    const order: PastelPalette[] = ['pink', 'yellow', 'sky'];
    setPalette((prev) => order[(order.indexOf(prev) + 1) % order.length] ?? 'pink');
  };

  const p = PALETTES[palette];
  const { current, hourly } = report;
  const maxCols = size === '1x2' ? 3 : 4;
  const slots = hourly.slice(0, maxCols);
  const temp = Math.round(current.temperature);
  const high = Math.round(current.high);
  const low = Math.round(current.low);

  return (
    <div
      onClick={cyclePalette}
      role="button"
      tabIndex={0}
      title="Clicca per cambiare colore (Pink / Yellow / Sky)"
      className={`relative w-full h-full flex flex-col justify-between p-4 rounded-3xl ${p.bg} ${p.text} ${p.border} border backdrop-blur-2xl shadow-2xl overflow-hidden select-none cursor-pointer transition-colors duration-300`}
    >
      {/* Top: Big signed temperature + Glowing 3D Orange Sun Sphere */}
      <div className="relative z-10 flex items-start justify-between gap-2">
        <div className="flex flex-col">
          <span className="text-4xl font-bold tracking-tighter leading-none tabular-nums">
            {temp > 0 ? `+${temp}°` : `${temp}°`}
          </span>
          <span className={`text-[11px] font-medium mt-1.5 tabular-nums ${p.muted}`}>
            {msg.highShort}: {high > 0 ? `+${high}°` : `${high}°`}{' '}
            {msg.lowShort}: {low > 0 ? `+${low}°` : `${low}°`}
          </span>
        </div>

        {/* 3D Glowing Sun Orb */}
        <div
          aria-hidden="true"
          className="w-11 h-11 rounded-full shrink-0"
          style={{
            background:
              'radial-gradient(circle at 34% 30%, #fde047 0%, #fb923c 55%, #ea580c 100%)',
            boxShadow: '0 0 24px rgba(249, 115, 22, 0.55)',
          }}
        />
      </div>

      {/* Bottom: Clean Hourly Columns */}
      <div className={`relative z-10 grid gap-2 pt-2 mt-auto ${size === '1x2' ? 'grid-cols-3' : 'grid-cols-4'}`}>
        {slots.map((slot) => (
          <div key={slot.time} className="flex flex-col items-center gap-1 text-center">
            <span className={`text-[10px] font-semibold tabular-nums ${p.muted}`}>
              {slot.time}
            </span>
            <WeatherIconView iconName={slot.weatherIcon} size={16} />
            <span className="text-[11px] font-bold tabular-nums">
              {slot.temperature > 0 ? `+${Math.round(slot.temperature)}°` : `${Math.round(slot.temperature)}°`}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};
