import { type FC } from 'react';
import type { WeatherReport, WidgetSize } from '~types';
import { useLauncherState } from '@/context/LauncherStateContext';
import { getMessages, type LaunchMeLang } from '@/i18n/launchmeLocale';
import { WeatherIconView } from './WeatherIconView';

interface WeatherStyleProps {
  report: WeatherReport;
  size?: WidgetSize;
}

export const BoldWeather: FC<WeatherStyleProps> = ({ report, size = '1x2' }) => {
  const { theme } = useLauncherState();
  const lang: LaunchMeLang = (theme.language as LaunchMeLang) || 'it';
  const msg = getMessages(lang);
  const { current, cityName } = report;
  const cleanCity = (cityName.split(',')[0] ?? '').trim() || msg.defaultCity;
  const temp = Math.round(current.temperature);
  const feels = Math.round(current.apparentTemperature);

  return (
    <div
      className={`relative w-full h-full flex flex-col justify-between ${
        size === '1x2' ? 'p-3' : 'p-4'
      } rounded-3xl bg-neutral-950/65 backdrop-blur-2xl border border-white/18 shadow-2xl overflow-hidden text-white select-none`}
    >
      {/* Subtle diagonal warm-amber & cool-cobalt liquid glass caustic ray */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'linear-gradient(125deg, rgba(56,189,248,0.14) 0%, transparent 45%, rgba(251,146,60,0.12) 100%)',
        }}
      />

      {/* Editorial high-contrast typographic statement */}
      <div className="relative z-10 flex flex-col justify-center flex-1 min-w-0">
        {size === '1x2' ? (
          <div className="flex flex-col gap-1 min-w-0">
            <div className="text-[28px] font-bold leading-none tabular-nums text-white">
              {temp}°
            </div>
            <div className="text-xs font-semibold text-white/90 truncate">
              {cleanCity}
            </div>
            <div className="text-[11px] text-white/60 tabular-nums truncate">
              {msg.feels} {feels}°
            </div>
          </div>
        ) : (
          <div className="text-[clamp(14px,1.45vw,20px)] leading-[1.15] font-bold tracking-tight min-w-0">
            <span className="text-white tabular-nums">{temp}°</span>{' '}
            <span className="text-white/45 font-semibold">{msg.nowIn}</span>{' '}
            <span className="text-white">{cleanCity}</span>{' '}
            <span className="text-white/45 font-semibold">{msg.feels}</span>{' '}
            <span className="text-white tabular-nums">{feels}°</span>
          </div>
        )}
      </div>

      {/* Bottom: Minimal weather glyph + condition */}
      <div className="relative z-10 flex items-center gap-2 pt-2 min-w-0">
        <span className="shrink-0">
          <WeatherIconView iconName={current.weatherIcon} size={18} />
        </span>
        <span
          className={
            size === '1x2'
              ? 'text-[11px] font-semibold leading-tight line-clamp-2 tracking-tight text-white'
              : 'text-xs font-semibold leading-tight line-clamp-2 tracking-tight text-white'
          }
        >
          {current.weatherDescription}
        </span>
      </div>
    </div>
  );
};
