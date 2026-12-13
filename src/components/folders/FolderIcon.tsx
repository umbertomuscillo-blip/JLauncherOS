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

export const FolderIcon: React.FC<FolderIconProps> = memo(
  ({
    folder,
    appsMap,
    sizePx = 80,
    iconRevision = 0,
    iconAppearance = 'light',
    glassTintColorHex = '#0a84ff',
  }) => {
    const miniIconSize = Math.max(13, Math.floor(sizePx / 3.9));

    // Prime 9 app per la griglia 3×3 in Liquid Glass Apple 27
    const previewApps = folder.appIds
      .slice(0, 9)
      .map((id) => appsMap.get(id))
      .filter((a): a is AppItem => a !== undefined);

    return (
      <div
        style={{
          width: sizePx,
          height: sizePx,
          background: 'var(--lg-ultrathin)',
          boxShadow: 'var(--lg-specular), 0 12px 28px -10px rgba(0, 0, 0, 0.36)',
          backdropFilter: 'blur(var(--lg-blur)) saturate(var(--lg-sat))',
          WebkitBackdropFilter: 'blur(var(--lg-blur)) saturate(var(--lg-sat))',
        }}
        className="relative p-1.5 flex items-center justify-center rounded-[22.5%] overflow-hidden transition-transform duration-200"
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
          <div className="flex flex-col items-center justify-center gap-1 text-[var(--ink-secondary)]">
            <Folder size={Math.floor(sizePx * 0.42)} />
          </div>
        )}
      </div>
    );
  },
);

FolderIcon.displayName = 'FolderIcon';
export default FolderIcon;
