import { useEffect, useState } from 'react';
import { fetchLocalWeather, getOfflineFallbackReport } from '@/services/weatherService';
import type { WeatherReport } from '~types';

/**
 * Carica il meteo locale con geolocalizzazione e fallback su Bari, aggiornandosi ogni 15 minuti.
 */
export function useNotchWeather(isAnimationPaused: boolean, weatherCity?: string): WeatherReport {
  const fallbackCity = weatherCity || 'Bari, Italia';
  const [weatherReport, setWeatherReport] = useState<WeatherReport>(() =>
    getOfflineFallbackReport(fallbackCity),
  );

  useEffect(() => {
    if (isAnimationPaused) return;
    let active = true;

    const loadWeather = async () => {
      const report = await fetchLocalWeather(fallbackCity);
      if (active) {
        setWeatherReport(report);
      }
    };

    void loadWeather();
    const interval = window.setInterval(() => {
      void loadWeather();
    }, 15 * 60 * 1000);

    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [isAnimationPaused, fallbackCity]);

  return weatherReport;
}
