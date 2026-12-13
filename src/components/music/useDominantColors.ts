import { useEffect, useState } from 'react';

export interface DominantPalette {
  primary: string;
  secondary: string;
  accent: string;
  darkMuted: string;
  sourceUrl?: string;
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

        // Estrae i colori più vividi/saturi evitando bianco, nero e grigi neutri
        const scored: Array<{ r: number; g: number; b: number; score: number; sat: number; lum: number }> = [];
        for (let i = 0; i < 256; i++) {
          const off = i * 4;
          const r = data[off] ?? 0;
          const g = data[off + 1] ?? 0;
          const b = data[off + 2] ?? 0;
          const max = Math.max(r, g, b);
          const min = Math.min(r, g, b);
          const lum = (r + g + b) / 3;
          const sat = max - min;

          const isNearWhite = lum > 225 && sat < 30;
          const isNearBlack = lum < 35;
          const isGray = sat < 22;

          let score = sat * 2.2;
          if (!isNearWhite && !isNearBlack && !isGray) {
            score += 80 + (lum >= 55 && lum <= 210 ? 40 : 0);
          } else if (isNearWhite) {
            score -= 100;
          } else if (isNearBlack) {
            score -= 150;
          }
          scored.push({ r, g, b, score, sat, lum });
        }

        scored.sort((a, b) => b.score - a.score);
        const best = scored[0] ?? pick(36);
        const second =
          scored.find(
            (c) =>
              Math.abs(c.r - best.r) + Math.abs(c.g - best.g) + Math.abs(c.b - best.b) > 65,
          ) ?? scored[1] ?? best;

        const bestAccent = scored.find((c) => c.lum > 55 && c.sat > 25) ?? best;
        const accentLum = (bestAccent.r + bestAccent.g + bestAccent.b) / 3;

        setPalette({
          primary: rgbHex(best.r, best.g, best.b),
          secondary: rgbHex(second.r, second.g, second.b),
          accent: accentLum < 60 ? '#e2e8f0' : rgbHex(bestAccent.r, bestAccent.g, bestAccent.b),
          darkMuted: '#090b10',
          sourceUrl: imageUrl,
        });
      } catch {
        setPalette({ ...DEFAULT_PALETTE, sourceUrl: imageUrl });
      }
    };

    img.onerror = () => {
      if (!cancelled) setPalette({ ...DEFAULT_PALETTE, sourceUrl: imageUrl });
    };

    img.src = imageUrl;

    return () => {
      cancelled = true;
    };
  }, [imageUrl]);

  return palette;
}
