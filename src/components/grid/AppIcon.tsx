import React, { memo, useState } from 'react';
import { iconSrc } from '@/services/tauriBridge';

export interface AppIconProps {
  id: string;
  name: string;
  iconCachePath: string;
  customIconPath?: string;
  removeIconBg?: boolean;
  sizePx?: number;
  iconRevision?: number;
  iconAppearance?: 'light' | 'dark' | 'tinted' | 'clear_colored';
  disableGlassOnIconsForGpu?: boolean;
  glassTintColorHex?: string;
}

function stringToColor(str: string): string {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = str.charCodeAt(i) + ((hash << 5) - hash);
  }
  const c = (hash & 0x00ffffff).toString(16).toUpperCase();
  return `#${'00000'.substring(0, 6 - c.length)}${c}`;
}

export const AppIcon: React.FC<AppIconProps> = memo(
  ({
    id,
    name,
    iconCachePath,
    customIconPath,
    removeIconBg,
    sizePx = 80,
    iconRevision = 0,
    iconAppearance = 'light',
    disableGlassOnIconsForGpu = true,
    glassTintColorHex = '#000000',
  }) => {
    const [hasError, setHasError] = useState(false);

    // Initial letters fallback
    const initials = name
      .split(' ')
      .slice(0, 2)
      .map((w) => w[0] || '')
      .join('')
      .toUpperCase();

    // Icon source: custom icon ha la priorità, poi cache nativa
    const effectivePath = customIconPath || iconCachePath;
    const src = effectivePath ? `${iconSrc(effectivePath)}?rev=${iconRevision}` : '';

    // Stile CSS di aspetto dell'icona (dark, tinted, clear_colored)
    let filterStyle = '';
    if (iconAppearance === 'dark') {
      filterStyle = 'brightness(0.82) contrast(1.12) saturate(0.9)';
    } else if (iconAppearance === 'tinted' && glassTintColorHex) {
      filterStyle = 'sepia(0.65) hue-rotate(180deg) saturate(1.8)';
    }

    // Clear colored wrapper: se abilitato, racchiude l'icona in uno squircle traslucido coordinato
    const isClearColored = iconAppearance === 'clear_colored';

    if (!src || hasError) {
      const bgColor = stringToColor(id);
      return (
        <div
          style={{
            width: sizePx,
            height: sizePx,
            backgroundImage: `linear-gradient(155deg, ${bgColor}, color-mix(in srgb, ${bgColor} 55%, #090b10))`,
          }}
          className="flex select-none items-center justify-center rounded-[22%] border border-white/20 text-xl font-semibold tracking-tight text-white/95 shadow-[inset_0_1px_0_rgba(255,255,255,0.28),0_6px_16px_rgba(0,0,0,0.32)] drop-shadow-sm"
          aria-hidden="true"
        >
          {initials}
        </div>
      );
    }

    // Le icone .icns contengono già lo squircle di macOS: aggiungere un
    // border-radius le taglia di netto e l'ombra rettangolare lascia un
    // alone scuro negli angoli. Il raggio serve solo alle icone custom.
    const imageElement = (
      <img
        src={src}
        alt=""
        draggable={false}
        decoding="async"
        onError={() => setHasError(true)}
        style={{
          width: isClearColored ? Math.floor(sizePx * 0.78) : sizePx,
          height: isClearColored ? Math.floor(sizePx * 0.78) : sizePx,
          filter: filterStyle || undefined,
          mixBlendMode: removeIconBg ? 'screen' : 'normal',
        }}
        className={`select-none pointer-events-none object-contain transition-[filter,opacity] duration-150 ${
          customIconPath ? 'rounded-[22%]' : ''
        }`}
      />
    );

    if (isClearColored) {
      return (
        <div
          style={{
            width: sizePx,
            height: sizePx,
            backgroundColor: disableGlassOnIconsForGpu
              ? 'rgba(255, 255, 255, 0.12)'
              : 'rgba(255, 255, 255, 0.18)',
            // Zero-overhead GPU M4: disattiva backdrop-filter se disableGlassOnIconsForGpu è true
            backdropFilter: disableGlassOnIconsForGpu ? 'none' : 'blur(12px)',
            WebkitBackdropFilter: disableGlassOnIconsForGpu ? 'none' : 'blur(12px)',
          }}
          className={`flex items-center justify-center rounded-2xl border border-white/25 shadow-lg shadow-black/20 select-none overflow-hidden transition-all ${
            disableGlassOnIconsForGpu ? '' : 'lm-liquid-specular'
          }`}
        >
          {imageElement}
        </div>
      );
    }

    return imageElement;
  },
);

AppIcon.displayName = 'AppIcon';
export default AppIcon;
