import { useEffect } from 'react';
import type { WallpaperType } from '~types';
import { iconSrc } from '@/services/tauriBridge';

/**
 * Lettura ambientale del fondo: luminanza relativa (0..1) e hue (gradi).
 * Alimenta --ambient-lum / --ambient-hue, da cui il CSS deriva densità del
 * vetro, polarità del filo speculare e tinta del materiale.
 */
interface AmbientReading {
  lum: number;
  hue: number;
}

const CACHE = new Map<string, AmbientReading>();

/** Luminanza relativa (WCAG) da canali sRGB 0..255. */
function relativeLuminance(r: number, g: number, b: number): number {
  const toLinear = (channel: number): number => {
    const s = channel / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

/** Hue (gradi) del colore medio, 0 se il fondo è acromatico. */
function hueOf(r: number, g: number, b: number): number {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  if (delta < 6) return 216; // fondo grigio: hue neutro di default
  let hue: number;
  if (max === r) {
    hue = ((g - b) / delta) % 6;
  } else if (max === g) {
    hue = (b - r) / delta + 2;
  } else {
    hue = (r - g) / delta + 4;
  }
  hue *= 60;
  return hue < 0 ? hue + 360 : hue;
}

/**
 * Scrim applicato da WallpaperRenderer sopra il fondo
 * (rgba(0,0,0, 0.15 + blur * 0.35)). Va replicato, altrimenti campioniamo
 * un'immagine che l'utente non vede: la vede attenuata.
 */
function scrimAlpha(blurIntensity: number): number {
  return Math.min(0.65, 0.15 + (blurIntensity / 100) * 0.35);
}

/** Stima del fondo quando i pixel non sono leggibili (gradienti, video). */
function fallbackFor(type: WallpaperType, hasFilePath: boolean): AmbientReading {
  const hour = new Date().getHours();
  const isDay = hour >= 6 && hour <= 18;
  const isGoldenHour = hour < 8 || hour > 16;

  switch (type) {
    case 'dynamic_sun':
      if (!isDay) return { lum: 0.05, hue: 228 };
      return isGoldenHour ? { lum: 0.26, hue: 22 } : { lum: 0.4, hue: 205 };
    case 'dynamic_heic':
      return isDay ? { lum: 0.38, hue: 202 } : { lum: 0.06, hue: 232 };
    case 'dynamic_weather':
      return { lum: 0.09, hue: 214 };
    case 'live_video':
      return { lum: 0.1, hue: 220 };
    case 'static':
    default:
      // Gradiente cosmico di fallback (#1e1b4b -> #020617) o immagine ignota.
      return { lum: hasFilePath ? 0.1 : 0.08, hue: hasFilePath ? 220 : 248 };
  }
}

/**
 * Campiona il wallpaper statico riducendolo a 16x16: media dei pixel,
 * luminanza in spazio lineare e hue. Best-effort: se il canvas è opaco
 * (protocollo asset senza CORS) restituisce null e si usa il fallback.
 */
async function sampleStaticWallpaper(filePath: string): Promise<AmbientReading | null> {
  const cached = CACHE.get(filePath);
  if (cached) return cached;

  try {
    const image = new Image();
    image.decoding = 'async';
    image.src = iconSrc(filePath);
    await image.decode();

    const size = 16;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) return null;

    context.drawImage(image, 0, 0, size, size);
    const { data } = context.getImageData(0, 0, size, size);

    let r = 0;
    let g = 0;
    let b = 0;
    let count = 0;
    for (let i = 0; i < data.length; i += 4) {
      const alpha = data[i + 3] ?? 0;
      if (alpha < 32) continue;
      r += data[i] ?? 0;
      g += data[i + 1] ?? 0;
      b += data[i + 2] ?? 0;
      count += 1;
    }
    if (count === 0) return null;

    r /= count;
    g /= count;
    b /= count;

    const reading: AmbientReading = {
      lum: relativeLuminance(r, g, b),
      hue: hueOf(r, g, b),
    };
    CACHE.set(filePath, reading);
    return reading;
  } catch (error) {
    console.warn('[useAmbientTint] Campionamento wallpaper non disponibile:', error);
    return null;
  }
}

/**
 * Scrive sul :root la luminanza e la hue del fondo, e le rimisura quando
 * cambia il wallpaper. Il materiale CSS si adatta: su un desktop chiaro il
 * vetro si fa più denso e il filo speculare si illumina, su uno scuro si
 * attenua.
 */
export function useAmbientTint(wallpaperType?: WallpaperType, filePath?: string, blurIntensity = 24): void {
  useEffect(() => {
    if (!wallpaperType) return;

    let cancelled = false;
    const root = document.documentElement;
    const scrim = scrimAlpha(blurIntensity);

    const apply = (reading: AmbientReading): void => {
      if (cancelled) return;
      const effectiveLum = reading.lum * (1 - scrim);
      root.style.setProperty('--ambient-lum', effectiveLum.toFixed(3));
      root.style.setProperty('--ambient-hue', String(Math.round(reading.hue)));
    };

    // 1. Stima immediata, così il materiale non "salta" al primo frame.
    apply(fallbackFor(wallpaperType, Boolean(filePath)));

    // 2. Misura reale, solo per fondi statici locali.
    if (wallpaperType === 'static' && filePath) {
      void sampleStaticWallpaper(filePath).then((reading) => {
        if (reading) apply(reading);
      });
    }

    return () => {
      cancelled = true;
    };
  }, [wallpaperType, filePath, blurIntensity]);
}

export default useAmbientTint;
