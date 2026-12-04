import React, { useEffect } from 'react';
import { LaunchMeDock } from '@/components/shelf/LaunchMeDock';
import { openVinylStudio } from '@/services/tauriBridge';

export const AppDock: React.FC = () => {
  useEffect(() => {
    document.documentElement.style.backgroundColor = 'transparent';
    document.body.style.backgroundColor = 'transparent';
  }, []);

  return (
    <div className="fixed inset-0 flex items-end justify-center pb-2 pointer-events-none bg-transparent select-none">
      <div className="pointer-events-auto">
        <LaunchMeDock onOpenVinylStudio={() => void openVinylStudio()} />
      </div>
    </div>
  );
};

export default AppDock;
