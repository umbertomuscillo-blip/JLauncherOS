import React, { useEffect } from 'react';
import { LaunchMeDock } from '@/components/shelf/LaunchMeDock';
import { openVinylStudio } from '@/services/tauriBridge';
import { useAppleStyleSwitchStore } from '@/stores/useAppleStyleSwitchStore';

export const AppDock: React.FC = () => {
  const colorMode = useAppleStyleSwitchStore((s) => s.colorMode);
  const resolvedTheme =
    colorMode === 'system'
      ? typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: light)').matches
        ? 'light'
        : 'dark'
      : colorMode;
  useEffect(() => {
    document.documentElement.style.backgroundColor = 'transparent';
    document.body.style.backgroundColor = 'transparent';
  }, []);

  return (
    <div data-apple-theme={resolvedTheme} className="fixed inset-0 flex items-end justify-center pb-2 pointer-events-none bg-transparent select-none">
      <div className="pointer-events-auto">
        <LaunchMeDock onOpenVinylStudio={() => void openVinylStudio()} />
      </div>
    </div>
  );
};

export default AppDock;
