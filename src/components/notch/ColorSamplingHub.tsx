import { FC, memo, useState, useCallback } from 'react';
import { Pipette, Copy, Check, Palette } from 'lucide-react';

interface ColorSamplingHubProps {
  onColorCopied?: (hex: string) => void;
  className?: string;
}

export const ColorSamplingHub: FC<ColorSamplingHubProps> = memo(({ onColorCopied, className = '' }) => {
  const [currentColor, setCurrentColor] = useState<string>('#0A84FF');
  const [copiedFormat, setCopiedFormat] = useState<'hex' | 'rgb' | null>(null);
  const [recentColors, setRecentColors] = useState<string[]>([
    '#0A84FF',
    '#30D158',
    '#FF9F0A',
    '#BF5AF2',
    '#FF453A',
  ]);

  // Conversione HEX to RGB
  const hexToRgb = (hex: string): string => {
    const clean = hex.replace('#', '');
    const r = parseInt(clean.substring(0, 2), 16) || 0;
    const g = parseInt(clean.substring(2, 4), 16) || 0;
    const b = parseInt(clean.substring(4, 6), 16) || 0;
    return `rgb(${r}, ${g}, ${b})`;
  };

  // EyeDropper API (Chromium / WebKit moderno nativo)
  const handlePickColor = useCallback(async () => {
    try {
      if (window.EyeDropper) {
        const eyeDropper = new window.EyeDropper();
        const result = await eyeDropper.open();
        if (result && result.sRGBHex) {
          const hex = result.sRGBHex.toUpperCase();
          setCurrentColor(hex);
          setRecentColors((prev) => [hex, ...prev.filter((c) => c !== hex)].slice(0, 8));
        }
      } else {
        // Fallback mockup color cycling
        const palette = ['#0A84FF', '#10B981', '#F59E0B', '#EC4899', '#8B5CF6'];
        const random = palette[Math.floor(Math.random() * palette.length)] || '#0A84FF';
        setCurrentColor(random);
      }
    } catch (e) {
      console.warn('[ColorSamplingHub] Campionamento annullato o fallito:', e);
    }
  }, []);

  const copyToClipboard = async (text: string, format: 'hex' | 'rgb') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedFormat(format);
      onColorCopied?.(text);
      window.setTimeout(() => setCopiedFormat(null), 1500);
    } catch (err) {
      console.error('[ColorSamplingHub] Impossibile copiare colore:', err);
    }
  };

  return (
    <div className={`flex items-center justify-between gap-4 w-full h-full px-4 py-2 select-none ${className}`}>
      {/* Sinistra: Swatch Color Preview con Bottone Campionatore Pipetta */}
      <div className="flex items-center gap-3 shrink-0">
        <button
          type="button"
          onClick={handlePickColor}
          title="Fai clic per campionare un colore da qualsiasi punto dello schermo"
          className="relative group w-12 h-12 rounded-xl border border-white/20 shadow-md flex items-center justify-center transition-transform active:scale-95 cursor-pointer overflow-hidden shrink-0"
          style={{ backgroundColor: currentColor }}
        >
          <div className="absolute inset-0 bg-black/25 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
            <Pipette size={18} className="text-white drop-shadow" />
          </div>
        </button>

        <div className="flex flex-col shrink-0">
          <span className="text-[10px] text-white/60 font-medium whitespace-nowrap">Colore Campionato</span>
          <span className="text-sm font-bold text-white font-mono tracking-wider whitespace-nowrap tabular-nums">{currentColor}</span>
          <span className="text-[10px] text-white/50 font-mono whitespace-nowrap tabular-nums">{hexToRgb(currentColor)}</span>
        </div>
      </div>

      {/* Centro: Azioni di Copia Rapida HEX / RGB */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => copyToClipboard(currentColor, 'hex')}
          className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 border border-white/15 text-white text-xs font-mono font-medium transition-all active:scale-95"
        >
          {copiedFormat === 'hex' ? <Check size={12} className="text-emerald-400" /> : <Copy size={12} />}
          <span>{copiedFormat === 'hex' ? 'Copiato' : 'HEX'}</span>
        </button>

        <button
          type="button"
          onClick={() => copyToClipboard(hexToRgb(currentColor), 'rgb')}
          className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 border border-white/15 text-white text-xs font-mono font-medium transition-all active:scale-95"
        >
          {copiedFormat === 'rgb' ? <Check size={12} className="text-emerald-400" /> : <Copy size={12} />}
          <span>{copiedFormat === 'rgb' ? 'Copiato' : 'RGB'}</span>
        </button>
      </div>

      {/* Destra: Palette Campioni Recenti */}
      <div className="flex flex-col items-end gap-1">
        <div className="flex items-center gap-1 text-[9px] text-white/60">
          <Palette size={10} />
          <span>Recenti</span>
        </div>
        <div className="flex items-center gap-1">
          {recentColors.map((col, idx) => (
            <button
              key={`${col}-${idx}`}
              type="button"
              onClick={() => setCurrentColor(col)}
              className={`w-4 h-4 rounded-full border transition-transform hover:scale-110 ${
                currentColor === col ? 'border-white scale-105' : 'border-white/20'
              }`}
              style={{ backgroundColor: col }}
              title={col}
            />
          ))}
        </div>
      </div>
    </div>
  );
});

ColorSamplingHub.displayName = 'ColorSamplingHub';
export default ColorSamplingHub;
