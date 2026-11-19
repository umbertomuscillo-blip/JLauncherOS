import React, { memo } from 'react';
import { Folder } from 'lucide-react';
import type { AppItem, FolderItem, IconAppearance } from '~types';
import AppIcon from '@/components/grid/AppIcon';

interface FolderIconProps {
  folder: FolderItem;
  appsMap: Map<string, AppItem>;
  sizePx?: number;
  iconRevision?: number;
  iconAppearance?: IconAppearance;
  glassTintColorHex?: string;
}

const TabbedFinderSilhouette: React.FC<{
  sizePx: number;
  frontBackground: string;
  backTabColor: string;
  children: React.ReactNode;
}> = ({ sizePx, frontBackground, backTabColor, children }) => (
  <div
    style={{ width: sizePx, height: sizePx }}
    className="relative flex flex-col justify-end select-none drop-shadow-[0_10px_22px_rgba(0,0,0,0.42)]"
  >
    {/* Linguetta superiore sinistra macOS Finder */}
    <div
      style={{
        width: '46%',
        height: '20%',
        background: backTabColor,
        borderTopLeftRadius: Math.max(6, Math.round(sizePx * 0.14)),
        borderTopRightRadius: Math.max(8, Math.round(sizePx * 0.16)),
      }}
      className="relative z-0 ml-[3%] border-t border-l border-white/30"
    />
    {/* Foglio bianco interno che affiora */}
    <div
      style={{
        height: '12%',
        width: '88%',
        marginTop: '-6%',
      }}
      className="relative z-0 mx-auto rounded-t-md bg-white/85 shadow-inner"
    />
    {/* Tasca frontale della cartella */}
    <div
      style={{
        height: '76%',
        background: frontBackground,
        borderRadius: Math.max(10, Math.round(sizePx * 0.19)),
        marginTop: '-6%',
      }}
      className="relative z-10 w-full flex items-center justify-center overflow-hidden border border-white/35 shadow-[inset_0_1px_1px_rgba(255,255,255,0.5)]"
    >
      {children}
    </div>
  </div>
);

export const FolderIcon: React.FC<FolderIconProps> = memo(
  ({
    folder,
    appsMap,
    sizePx = 80,
    iconRevision = 0,
    iconAppearance = 'light',
    glassTintColorHex = '#0a84ff',
  }) => {
    const { style } = folder;
    const isTabbed =
      style.folderShape === 'macos_tabbed' ||
      style.type === 'emoji' ||
      style.type === 'image' ||
      style.type === 'color';
    const miniIconSize = Math.max(13, Math.floor(sizePx / 3.9));

    // Prime 9 app per la griglia 3×3 stile LaunchMe
    const previewApps = folder.appIds
      .slice(0, 9)
      .map((id) => appsMap.get(id))
      .filter((a): a is AppItem => a !== undefined);

    // 1. Tabbed macOS Folder con Cover Image / Pattern
    if (style.type === 'image' && style.coverImagePath) {
      return (
        <TabbedFinderSilhouette
          sizePx={sizePx}
          frontBackground="#1e293b"
          backTabColor={style.colorHex || '#334155'}
        >
          <img
            src={style.coverImagePath}
            alt={folder.name}
            className="w-full h-full object-cover"
            onError={(e) => {
              (e.currentTarget as HTMLElement).style.display = 'none';
            }}
          />
        </TabbedFinderSilhouette>
      );
    }

    // 2. Tabbed macOS Folder con Emoji 3D / Colore
    if (isTabbed) {
      const tint = style.colorHex || '#38bdf8';
      return (
        <TabbedFinderSilhouette
          sizePx={sizePx}
          backTabColor={`color-mix(in srgb, ${tint} 72%, #0f172a)`}
          frontBackground={`linear-gradient(175deg, color-mix(in srgb, ${tint} 92%, white) 0%, ${tint} 48%, color-mix(in srgb, ${tint} 76%, #090d16) 100%)`}
        >
          {style.type === 'emoji' && style.emoji ? (
            <span
              style={{ fontSize: Math.floor(sizePx * 0.4) }}
              className="drop-shadow-[0_2px_6px_rgba(0,0,0,0.3)]"
              role="img"
              aria-label={folder.name}
            >
              {style.emoji}
            </span>
          ) : previewApps.length > 0 ? (
            <div className="grid grid-cols-3 gap-0.5 p-1.5 w-full h-full items-center justify-items-center">
              {previewApps.slice(0, 6).map((app) => (
                <AppIcon
                  key={app.id}
                  id={app.id}
                  name={app.name}
                  iconCachePath={app.iconCachePath}
                  sizePx={Math.max(11, Math.floor(miniIconSize * 0.85))}
                  iconRevision={iconRevision}
                  iconAppearance={iconAppearance}
                  glassTintColorHex={glassTintColorHex}
                />
              ))}
            </div>
          ) : (
            <Folder size={Math.floor(sizePx * 0.36)} className="text-white/90 drop-shadow" />
          )}
        </TabbedFinderSilhouette>
      );
    }

    // 3. Stile Default LaunchMe: Liquid Glass Squircle con Griglia 3×3 (fino a 9 mini-icone)
    return (
      <div
        style={{ width: sizePx, height: sizePx }}
        className="relative p-1.5 flex items-center justify-center rounded-[22.5%] bg-white/14 hover:bg-white/20 backdrop-blur-2xl border border-white/25 shadow-[inset_0_1px_0_rgba(255,255,255,0.35),0_10px_24px_rgba(0,0,0,0.32)] overflow-hidden transition-all duration-200"
      >
        {previewApps.length > 0 ? (
          <div className="grid grid-cols-3 gap-1 w-full h-full items-center justify-items-center">
            {previewApps.map((app) => (
              <AppIcon
                key={app.id}
                id={app.id}
                name={app.name}
                iconCachePath={app.iconCachePath}
                sizePx={miniIconSize}
                iconRevision={iconRevision}
                iconAppearance={iconAppearance}
                glassTintColorHex={glassTintColorHex}
              />
            ))}
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center gap-1 text-white/50">
            <Folder size={Math.floor(sizePx * 0.42)} />
          </div>
        )}
      </div>
    );
  },
);

FolderIcon.displayName = 'FolderIcon';
export default FolderIcon;
