import { memo, useCallback, useEffect, useState, type FC } from 'react';
import type { WeatherReport, WeatherWidgetStyle, WidgetConfig, WidgetSize } from '~types';
import { useVisibilityPause } from '@/context/VisibilityPauseContext';
import { fetchWeatherData, getOfflineFallbackReport } from '@/services/weatherService';
import { MinimalWeather } from './weather/MinimalWeather';
import { CompactWeather } from './weather/CompactWeather';
import { ForecastWeather } from './weather/ForecastWeather';
import { PanelWeather } from './weather/PanelWeather';
import { AlmanacWeather } from './weather/AlmanacWeather';
import { HorizonWeather } from './weather/HorizonWeather';
import { BoldWeather } from './weather/BoldWeather';
import { StoryWeather } from './weather/StoryWeather';
import { PastelWeather } from './weather/PastelWeather';
import { Sunrise, Sunset, Droplets, Wind, CloudRain, Sparkles } from 'lucide-react';
import { WeatherIconView } from './weather/WeatherIconView';
import { useNightLabV2Store } from '@/stores/useNightLabV2Store';

interface WeatherWidgetProps {
  widget: WidgetConfig;
  size?: WidgetSize;
  onUpdateWidget?: (patch: Partial<WidgetConfig>) => void;
}

export const WeatherWidget: FC<WeatherWidgetProps> = memo(({ widget, size = widget.size }) => {
  const { isAnimationPaused } = useVisibilityPause();
  const [report, setReport] = useState<WeatherReport>(() =>
    getOfflineFallbackReport(
      (widget.settings?.cityName as string) || 'Bari, Italia',
      (widget.settings?.latitude as number) || 41.1171,
      (widget.settings?.longitude as number) || 16.8719,
    ),
  );

  const style: WeatherWidgetStyle =
    (widget.settings?.style as WeatherWidgetStyle) || 'compact';
  const v2Enabled = useNightLabV2Store((s) => s.enabled);
  const v2Widgets = useNightLabV2Store((s) => s.features.widgetsV2);

  const loadWeather = useCallback(async () => {
    const lat = (widget.settings?.latitude as number) || 41.1171;
    const lon = (widget.settings?.longitude as number) || 16.8719;
    const city = (widget.settings?.cityName as string) || 'Bari, Italia';

    try {
      const data = await fetchWeatherData(lat, lon, city);
      setReport(data);
    } catch (err) {
      console.warn('[WeatherWidget] Errore caricamento meteo:', err);
    }
  }, [widget.settings]);

  useEffect(() => {
    if (isAnimationPaused) return;

    void loadWeather();
    // Refresh ogni 15 minuti quando visibile
    const interval = window.setInterval(() => {
      void loadWeather();
    }, 15 * 60 * 1000);

    return () => window.clearInterval(interval);
  }, [isAnimationPaused, loadWeather]);

  if (v2Enabled && v2Widgets && (style === 'forecast' || style === 'horizon' || style === 'compact')) {
    const { current, daily, hourly, cityName } = report;
    const days = daily.slice(0, 4);
    const rawMin = Math.min(...days.map((d) => d.tempMin));
    const rawMax = Math.max(...days.map((d) => d.tempMax));
    // Scarto grigio di 3°C ai lati così le barre non toccano mai i bordi (#11)
    const scaleMin = rawMin - 3;
    const scaleMax = rawMax + 3;
    const totalRange = Math.max(1, scaleMax - scaleMin);
    const precipChance = hourly[0]?.precipitationProbability ?? 0;
    const todayDotPct = Math.min(97, Math.max(3, ((current.temperature - scaleMin) / totalRange) * 100));

    // Posizione reale del sole lungo la curva Alba → Tramonto
    const parseMins = (hhmm: string | undefined, fallback: number) => {
      if (!hhmm || !hhmm.includes(':')) return fallback;
      const [h, m] = hhmm.split(':').map(Number);
      return Number.isFinite(h) && Number.isFinite(m) ? (h! * 60 + m!) : fallback;
    };
    const nowDate = new Date();
    const nowMins = nowDate.getHours() * 60 + nowDate.getMinutes();
    const riseMins = parseMins(daily[0]?.sunrise, 6 * 60 + 50);
    const setMins = parseMins(daily[0]?.sunset, 16 * 60 + 45);
    const sunT = Math.min(1, Math.max(0, (nowMins - riseMins) / Math.max(1, setMins - riseMins)));
    const sunX = 12 + sunT * 216;
    const sunY = Math.pow(1 - sunT, 2) * 34 + 2 * (1 - sunT) * sunT * 2 + Math.pow(sunT, 2) * 34;

    return (
      <div className="relative flex h-full w-full flex-col justify-between overflow-hidden rounded-3xl border border-white/25 bg-neutral-950/78 p-3.5 text-white shadow-2xl backdrop-blur-2xl select-none">
        {/* V2 Horizon Solar Curve Background */}
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 82% 24%, rgba(251,191,36,0.22) 0%, rgba(56,189,248,0.12) 45%, transparent 75%)',
          }}
        />
        <div className="relative z-10 flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <Sparkles size={11} className="text-amber-300 shrink-0" />
              <span className="truncate text-[10px] font-extrabold uppercase tracking-wider text-sky-300">
                {cityName.split(',')[0] || 'Bari'} · Horizon V2
              </span>
            </div>
            <div className="mt-0.5 flex items-baseline gap-1.5">
              <span className="text-2xl font-black tracking-tight tabular-nums">
                {Math.round(current.temperature)}°C
              </span>
              <span className="truncate text-[11px] font-semibold text-white/75">
                {current.weatherDescription}
              </span>
            </div>
          </div>
          <WeatherIconView iconName={current.weatherIcon} size={22} />
        </div>

        {/* SVG Golden Solar Curve + Posizione Sole Reale (#11) */}
        <div className="relative z-10 my-1 flex flex-col gap-1">
          <svg viewBox="0 0 240 42" className="h-9 w-full overflow-visible">
            <line
              x1="8"
              y1="34"
              x2="232"
              y2="34"
              stroke="rgba(255,255,255,0.16)"
              strokeDasharray="3 3"
            />
            <path
              d="M 12 34 Q 120 2 228 34"
              fill="none"
              stroke="rgba(251,191,36,0.28)"
              strokeWidth="2"
              strokeLinecap="round"
            />
            <path
              d="M 12 34 Q 120 2 228 34"
              fill="none"
              stroke="#fbbf24"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeDasharray="240"
              strokeDashoffset={Math.round(240 * (1 - sunT))}
            />
            <circle cx={sunX} cy={sunY} r="10" fill="rgba(251,191,36,0.26)" />
            <circle cx={sunX} cy={sunY} r="4.8" fill="#fbbf24" stroke="#ffffff" strokeWidth="1.2" />
          </svg>
          <div className="flex items-center justify-between text-[9.5px] font-semibold text-white/70 tabular-nums">
            <span className="flex items-center gap-1">
              <Sunrise size={10} className="text-amber-300" />
              {daily[0]?.sunrise || '06:38'}
            </span>
            <span className="flex items-center gap-2 text-sky-200">
              <span className="flex items-center gap-0.5">
                <Droplets size={9} />
                {Math.round(current.humidity)}%
              </span>
              <span className="flex items-center gap-0.5">
                <Wind size={9} />
                {Math.round(current.windSpeed)}km/h
              </span>
              <span className="flex items-center gap-0.5">
                <CloudRain size={9} />
                {Math.round(precipChance)}%
              </span>
            </span>
            <span className="flex items-center gap-1">
              <Sunset size={10} className="text-orange-400" />
              {daily[0]?.sunset || '16:42'}
            </span>
          </div>
        </div>

        {/* 4-Day Proportional Forecast Bars con scarto grigio + puntino temperatura Oggi (#11) */}
        <div className="relative z-10 flex flex-col gap-1 pt-0.5">
          {days.map((d, idx) => {
            const leftPct = Math.max(4, ((d.tempMin - scaleMin) / totalRange) * 100);
            const widthPct = Math.max(16, ((d.tempMax - d.tempMin) / totalRange) * 100);
            const isToday = idx === 0;
            return (
              <div key={d.date} className="flex items-center gap-1.5 text-[10.5px]">
                <span className={`w-8 truncate ${isToday ? 'font-bold text-white' : 'font-medium text-white/75'}`}>
                  {isToday ? 'Oggi' : d.dayName.slice(0, 3)}
                </span>
                <WeatherIconView iconName={d.weatherIcon} size={12} />
                <span className="w-5 text-right text-[9.5px] text-white/55 tabular-nums">
                  {Math.round(d.tempMin)}°
                </span>
                <div className="relative h-1.5 flex-1 overflow-visible rounded-full bg-white/12">
                  <div
                    className="absolute h-full rounded-full bg-gradient-to-r from-sky-400 via-amber-300 to-orange-500"
                    style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                  />
                  {isToday && (
                    <div
                      title={`Attuale: ${Math.round(current.temperature)}°C`}
                      className="absolute -top-[2px] w-2.5 h-2.5 rounded-full bg-white ring-2 ring-neutral-950 shadow-[0_0_6px_rgba(255,255,255,0.95)] z-10"
                      style={{ left: `calc(${todayDotPct}% - 5px)` }}
                    />
                  )}
                </div>
                <span className="w-5 text-right text-[9.5px] font-bold text-white tabular-nums">
                  {Math.round(d.tempMax)}°
                </span>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  switch (style) {
    case 'minimal':
      return <MinimalWeather report={report} size={size} />;
    case 'forecast':
      return <ForecastWeather report={report} size={size} />;
    case 'panel':
      return <PanelWeather report={report} size={size} />;
    case 'almanac':
      return <AlmanacWeather report={report} size={size} />;
    case 'horizon':
      return <HorizonWeather report={report} size={size} />;
    case 'bold':
      return <BoldWeather report={report} size={size} />;
    case 'story':
      return <StoryWeather report={report} size={size} />;
    case 'pastel':
      return <PastelWeather report={report} size={size} />;
    case 'compact':
    default:
      return <CompactWeather report={report} size={size} />;
  }
});

WeatherWidget.displayName = 'WeatherWidget';
export default WeatherWidget;
