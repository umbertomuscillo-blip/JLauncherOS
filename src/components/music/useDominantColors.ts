import { useEffect, useState } from 'react';

export interface DominantPalette {
  primary: string;
  secondary: string;
  accent: string;
  darkMuted: string;
}

const DEFAULT_PALETTE: DominantPalette = {
  primary: '#0a84ff',
  secondary: '#ff9f0a',
  accent: '#5ac8fa',
  darkMuted: '#090b10',
};

function rgbHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return `#${clamp(r)}${clamp(g)}${clamp(b)}`;
}

export function useDominantColors(imageUrl?: string): DominantPalette {
  const [palette, setPalette] = useState<DominantPalette>(DEFAULT_PALETTE);

  useEffect(() => {
    if (!imageUrl || typeof document === 'undefined') {
      setPalette(DEFAULT_PALETTE);
      return;
    }

    let cancelled = false;
    const img = new Image();
    img.crossOrigin = 'anonymous';

    img.onload = () => {
      if (cancelled) return;
      try {
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        canvas.width = 16;
        canvas.height = 16;
        ctx.drawImage(img, 0, 0, 16, 16);
        const data = ctx.getImageData(0, 0, 16, 16).data;

        const pick = (pixelIndex: number) => {
          const offset = pixelIndex * 4;
          return {
            r: data[offset] ?? 10,
            g: data[offset + 1] ?? 132,
            b: data[offset + 2] ?? 255,
          };
        };

        // Cerca il pixel più vibrante/luminoso nella cover per l'accent (evita nero su copertine dark)
        let bestAccent = pick(204);
        let bestScore = -1;
        for (let i = 0; i < 256; i++) {
          const off = i * 4;
          const r = data[off] ?? 0;
          const g = data[off + 1] ?? 0;
          const b = data[off + 2] ?? 0;
          const max = Math.max(r, g, b);
          const min = Math.min(r, g, b);
          const lum = (r + g + b) / 3;
          const sat = max - min;
          const score = sat * 1.4 + (lum > 70 && lum < 235 ? lum * 0.5 : 0);
          if (score > bestScore && lum > 55) {
            bestScore = score;
            bestAccent = { r, g, b };
          }
        }

        const p = pick(36);
        const s = pick(120);
        const accentLum = (bestAccent.r + bestAccent.g + bestAccent.b) / 3;

        setPalette({
          primary: rgbHex(p.r, p.g, p.b),
          secondary: rgbHex(s.r, s.g, s.b),
          accent: accentLum < 60 ? '#e2e8f0' : rgbHex(bestAccent.r, bestAccent.g, bestAccent.b),
          darkMuted: '#090b10',
        });
      } catch {
        setPalette(DEFAULT_PALETTE);
      }
    };

    img.onerror = () => {
      if (!cancelled) setPalette(DEFAULT_PALETTE);
    };

    img.src = imageUrl;

    return () => {
      cancelled = true;
    };
  }, [imageUrl]);

  return palette;
}
