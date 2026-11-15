import { FC, memo, useEffect, useState } from 'react';
import { PixelPet } from '@/components/notch/PixelPet';
import { getMediaStatus } from '@/services/tauriBridge';
import { useVisibilityPause } from '@/context/VisibilityPauseContext';
import type { MediaTrackInfo, WidgetConfig, WidgetSize } from '~types';

interface PixelPetWidgetProps {
  widget: WidgetConfig;
  size?: WidgetSize;
}

export const PixelPetWidget: FC<PixelPetWidgetProps> = memo(({ size = '2x2' }) => {
  const { isAnimationPaused } = useVisibilityPause();
  const [mediaInfo, setMediaInfo] = useState<MediaTrackInfo | null>(null);

  useEffect(() => {
    if (isAnimationPaused) return;

    let isMounted = true;
    const fetchStatus = async () => {
      try {
        const info = await getMediaStatus();
        if (isMounted) setMediaInfo(info);
      } catch (err) {
        console.warn('[PixelPetWidget] Impossibile recuperare stato multimediale:', err);
      }
    };

    void fetchStatus();
    const interval = window.setInterval(fetchStatus, 3000);

    return () => {
      isMounted = false;
      window.clearInterval(interval);
    };
  }, [isAnimationPaused]);

  const isPlaying = mediaInfo?.state === 'playing';

  return (
    <div className="w-full h-full flex items-center justify-center p-1">
      <PixelPet
        isPlayingMusic={isPlaying}
        trackTitle={mediaInfo?.title}
        compact={size === '1x1'}
        className="w-full h-full"
      />
    </div>
  );
});

PixelPetWidget.displayName = 'PixelPetWidget';
export default PixelPetWidget;
