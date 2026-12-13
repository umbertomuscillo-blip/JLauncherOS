import React, { memo, useState } from 'react';
import { iconSrc } from '@/services/tauriBridge';
import { MacAppSquircleIcon } from '@/components/icons/LaunchMeIcons';
import { resolveChromeIconPath } from '@/components/icons/chromeIconManifest';

interface IconVisualMetrics {
  scale: number;
  offsetYRatio: number;
}

const TARGET_ICON_FILL = 0.81;
const ICON_CACHE_STORAGE_KEY = 'jlauncheros_icon_bounds_v1';

const iconBoundsCache = new Map<string, IconVisualMetrics>();
let iconCacheHydrated = false;

function ensureIconCacheHydrated() {
  if (iconCacheHydrated || typeof sessionStorage === 'undefined') return;
  iconCacheHydrated = true;
  try {
    const raw = sessionStorage.getItem(ICON_CACHE_STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as Record<string, IconVisualMetrics>;
    for (const [k, v] of Object.entries(parsed)) {
      if (v && typeof v.scale === 'number' && typeof v.offsetYRatio === 'number') {
        iconBoundsCache.set(k, v);
      }
    }
  } catch {
    // ignore storage errors
  }
}

let persistCacheTimer: number | null = null;
function scheduleIconCachePersist() {
  if (typeof sessionStorage === 'undefined' || persistCacheTimer !== null) return;
  persistCacheTimer = window.setTimeout(() => {
    persistCacheTimer = null;
    try {
      const obj: Record<string, IconVisualMetrics> = {};
      iconBoundsCache.forEach((v, k) => {
        obj[k] = v;
      });
      sessionStorage.setItem(ICON_CACHE_STORAGE_KEY, JSON.stringify(obj));
    } catch {
      // ignore quota errors
    }
  }, 600);
}

function measureIconVisualMetrics(img: HTMLImageElement, cacheKey: string): IconVisualMetrics {
  ensureIconCacheHydrated();
  const cached = iconBoundsCache.get(cacheKey);
  if (cached) return cached;

  const fallback: IconVisualMetrics = { scale: 1, offsetYRatio: 0 };
  try {
    const sample = 32;
    const canvas = document.createElement('canvas');
    canvas.width = sample;
    canvas.height = sample;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return fallback;

    ctx.drawImage(img, 0, 0, sample, sample);
    const { data } = ctx.getImageData(0, 0, sample, sample);

    let minX = sample;
    let maxX = -1;
    let minY = sample;
    let maxY = -1;

    for (let y = 0; y < sample; y++) {
      for (let x = 0; x < sample; x++) {
        const alpha = data[(y * sample + x) * 4 + 3] ?? 0;
        if (alpha > 18) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }

    if (maxX < minX || maxY < minY) {
      iconBoundsCache.set(cacheKey, fallback);
      return fallback;
    }

    const contentW = (maxX - minX + 1) / sample;
    const contentH = (maxY - minY + 1) / sample;
    const fill = Math.max(contentW, contentH);
    const rawScale = fill > 0.1 ? TARGET_ICON_FILL / fill : 1;
    const scale = Math.max(0.84, Math.min(1.22, rawScale));

    const centerY = (minY + maxY + 1) / (2 * sample);
    const offsetYRatio = Math.max(-0.08, Math.min(0.08, 0.5 - centerY));

    const result = { scale, offsetYRatio };
    iconBoundsCache.set(cacheKey, result);
    scheduleIconCachePersist();
    return result;
  } catch {
    iconBoundsCache.set(cacheKey, fallback);
    return fallback;
  }
}

export interface AppIconProps {
  id: string;
  name: string;
  iconCachePath: string;
  customIconPath?: string;
  removeIconBg?: boolean;
  sizePx?: number;
  iconRevision?: number;
  iconAppearance?: 'light' | 'dark' | 'tinted' | 'clear_colored' | 'chrome';
  disableGlassOnIconsForGpu?: boolean;
  glassTintColorHex?: string;
}

export const AppIcon: React.FC<AppIconProps> = memo(
  ({
    name,
    iconCachePath,
    customIconPath,
    removeIconBg,
    sizePx = 80,
    iconRevision = 0,
    iconAppearance = 'light',
    disableGlassOnIconsForGpu = false,
    glassTintColorHex = '#0a84ff',
  }) => {
    const [hasError, setHasError] = useState(false);

    // Icon source: custom icon ha la priorità, poi cache nativa
    const effectivePath = customIconPath || iconCachePath;
    const src = effectivePath ? `${iconSrc(effectivePath)}?rev=${iconRevision}` : '';
    const [visualMetrics, setVisualMetrics] = useState<IconVisualMetrics>(() =>
      src ? (iconBoundsCache.get(src) ?? { scale: 1, offsetYRatio: 0 }) : { scale: 1, offsetYRatio: 0 },
    );

    const chromeAssetPath =
      iconAppearance === 'chrome' && !customIconPath ? resolveChromeIconPath(name) : null;
    const isProceduralChrome = iconAppearance === 'chrome' && !chromeAssetPath;
    // Stile CSS di aspetto dell'icona ('light', 'dark' o 'chrome' Dark Chrome AMOLED)
    const filterStyle = chromeAssetPath
      ? 'contrast(1.06) brightness(1.02)'
      : isProceduralChrome
      ? 'grayscale(0.92) contrast(1.42) brightness(0.78) drop-shadow(0 0 1px rgba(226,232,240,0.45))'
      : iconAppearance === 'dark'
      ? 'brightness(0.82) contrast(1.12) saturate(0.9)'
      : '';
    const isClearColored = false;

    if (!src || hasError) {
      return (
        <MacAppSquircleIcon
          name={name}
          size={sizePx}
          appearance={iconAppearance}
          tintColorHex={glassTintColorHex}
        />
      );
    }

    // Le icone .icns contengono già lo squircle di macOS: aggiungere un
    // border-radius le taglia di netto e l'ombra rettangolare lascia un
    // alone scuro negli angoli. Il raggio serve solo alle icone custom.
    const baseSize = isClearColored ? Math.floor(sizePx * 0.78) : sizePx;
    const offsetPx = Math.round(visualMetrics.offsetYRatio * baseSize);
    const rawImageElement = (
      <img
        src={chromeAssetPath ?? src}
        alt=""
        draggable={false}
        decoding="async"
        onLoad={(e) => {
          const next = measureIconVisualMetrics(e.currentTarget, src);
          if (
            Math.abs(next.scale - visualMetrics.scale) > 0.01 ||
            Math.abs(next.offsetYRatio - visualMetrics.offsetYRatio) > 0.005
          ) {
            setVisualMetrics(next);
          }
        }}
        onError={() => setHasError(true)}
        style={{
          width: baseSize,
          height: baseSize,
          filter: filterStyle || undefined,
          mixBlendMode: removeIconBg ? 'screen' : 'normal',
          transform: `translateY(${offsetPx}px) scale(${visualMetrics.scale.toFixed(3)})`,
        }}
        className={`select-none pointer-events-none transition-[filter,opacity,transform] duration-150 ${
          chromeAssetPath ? 'object-cover rounded-[22.5%]' : 'object-contain'
        } ${customIconPath && !chromeAssetPath ? 'rounded-[22%]' : ''}`}
      />
    );
    const imageElement =
      iconAppearance === 'chrome' ? (
        <div
          style={{
            width: baseSize,
            height: baseSize,
            background: 'var(--lg-regular)',
            boxShadow: 'var(--lg-specular), 0 10px 22px -6px rgba(0,0,0,0.46)',
          }}
          className="relative flex items-center justify-center overflow-hidden rounded-[22.5%] ring-[0.5px] ring-white/14"
        >
          {rawImageElement}
          {isProceduralChrome && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 rounded-[22.5%] bg-[linear-gradient(135deg,rgba(255,255,255,0.22)_0%,rgba(148,163,184,0.06)_38%,rgba(0,0,0,0.34)_68%,rgba(226,232,240,0.18)_100%)] mix-blend-overlay"
            />
          )}
        </div>
      ) : (
        rawImageElement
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

    return (
      <div
        style={{ width: sizePx, height: sizePx }}
        className="flex items-center justify-center shrink-0 overflow-visible"
      >
        {imageElement}
      </div>
    );
  },
);

AppIcon.displayName = 'AppIcon';
export default AppIcon;
