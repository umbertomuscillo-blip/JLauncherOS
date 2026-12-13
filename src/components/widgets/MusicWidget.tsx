import { memo, useCallback, useEffect, type FC } from 'react';
import type { MusicWidgetStyle, WidgetConfig, WidgetSize } from '~types';
import { useVisibilityPause } from '@/context/VisibilityPauseContext';
import {
  mediaNextTrack,
  mediaPlayPause,
  mediaPreviousTrack,
} from '@/services/tauriBridge';
import { retainMediaSubscription, useSystemMediaStore } from '@/stores/useSystemMediaStore';
import { MinimalMusicWidget } from './music/MinimalMusicWidget';
import { FullCoverMusicWidget } from './music/FullCoverMusicWidget';
import { VinylMusicWidget } from './music/VinylMusicWidget';
import { CdSlotMusicWidget } from './music/CdSlotMusicWidget';

interface MusicWidgetProps {
  widget: WidgetConfig;
  size?: WidgetSize;
  onUpdateWidget?: (patch: Partial<WidgetConfig>) => void;
}

export const MusicWidget: FC<MusicWidgetProps> = memo(({ widget, size = widget.size }) => {
  const { isAnimationPaused } = useVisibilityPause();
  const track = useSystemMediaStore((s) => s.mediaInfo);
  const refreshNow = useSystemMediaStore((s) => s.refreshNow);
  const isPlaying = track?.state === 'playing';

  const style: MusicWidgetStyle =
    (widget.settings?.style as MusicWidgetStyle) || 'minimal';

  useEffect(() => {
    if (isAnimationPaused) return;
    return retainMediaSubscription();
  }, [isAnimationPaused]);

  const handlePlayPause = useCallback(async () => {
    try {
      await mediaPlayPause();
      window.setTimeout(() => {
        void refreshNow();
      }, 250);
    } catch (err) {
      console.error('[MusicWidget] Play/Pause fallito:', err);
    }
  }, [refreshNow]);

  const handleNext = useCallback(async () => {
    try {
      await mediaNextTrack();
      window.setTimeout(() => {
        void refreshNow();
      }, 250);
    } catch (err) {
      console.error('[MusicWidget] Next fallito:', err);
    }
  }, [refreshNow]);

  const handlePrevious = useCallback(async () => {
    try {
      await mediaPreviousTrack();
      window.setTimeout(() => {
        void refreshNow();
      }, 250);
    } catch (err) {
      console.error('[MusicWidget] Previous fallito:', err);
    }
  }, [refreshNow]);

  if (style === 'vinyl') {
    const defaultSkin = widget.settings?.vinylSkin === 'white' ? 'white' : 'classic';
    return (
      <VinylMusicWidget
        track={track}
        isPlaying={isPlaying}
        size={size}
        defaultSkin={defaultSkin}
        onPlayPause={handlePlayPause}
        onNext={handleNext}
        onPrevious={handlePrevious}
      />
    );
  }

  if (style === 'cd_slot') {
    return (
      <CdSlotMusicWidget
        track={track}
        isPlaying={isPlaying}
        size={size}
        onPlayPause={handlePlayPause}
        onNext={handleNext}
        onPrevious={handlePrevious}
      />
    );
  }

  if (style === 'full_cover') {
    return (
      <FullCoverMusicWidget
        track={track}
        isPlaying={isPlaying}
        size={size}
        onPlayPause={handlePlayPause}
        onNext={handleNext}
        onPrevious={handlePrevious}
      />
    );
  }

  return (
    <MinimalMusicWidget
      track={track}
      isPlaying={isPlaying}
      size={size}
      onPlayPause={handlePlayPause}
      onNext={handleNext}
      onPrevious={handlePrevious}
    />
  );
});

MusicWidget.displayName = 'MusicWidget';
export default MusicWidget;
