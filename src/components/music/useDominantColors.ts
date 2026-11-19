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
          return rgbHex(data[offset] ?? 10, data[offset + 1] ?? 132, data[offset + 2] ?? 255);
        };

        setPalette({
          primary: pick(36),
          secondary: pick(120),
          accent: pick(204),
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
