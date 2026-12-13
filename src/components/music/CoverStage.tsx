import React from 'react';
import { Disc3 } from 'lucide-react';
import { useAnimatedArtwork } from '@/hooks/useAnimatedArtwork';
import { AnimatedCover } from './AnimatedCover';
import type { DominantPalette } from './useDominantColors';

export interface CoverStageProps {
  title: string;
  artist: string;
  album?: string;
  artworkUrl?: string;
  isPlaying: boolean;
  palette: DominantPalette;
}

export const CoverStage: React.FC<CoverStageProps> = ({
  title,
  artist,
  album,
  artworkUrl,
  isPlaying,
  palette,
}) => {
  const { animatedUrl } = useAnimatedArtwork({
    artist,
    album,
    title,
    enabled: Boolean(artworkUrl),
  });

  return (
    <div
      className="relative flex h-full w-full items-center justify-center overflow-hidden select-none"
      style={{
        background: `radial-gradient(circle at 50% 45%, ${palette.primary}66 0%, #06070b 90%)`,
      }}
    >
      {artworkUrl ? (
        <AnimatedCover
          staticUrl={artworkUrl}
          animatedUrl={animatedUrl}
          alt={title}
          active
          isPlaying={isPlaying}
          className="relative h-full w-full overflow-hidden"
          imgClassName="h-full w-full object-cover transition-transform duration-[4000ms] ease-out"
          imgStyle={{
            transform: isPlaying ? 'scale(1.045)' : 'scale(1)',
          }}
        />
      ) : (
        <div className="flex flex-col items-center gap-4 text-center">
          <Disc3 className="h-20 w-20 text-white/25" />
          <p className="text-lg font-semibold text-white/75">{title || 'Nessun brano attivo'}</p>
          {artist && <p className="text-sm text-white/45">{artist}</p>}
        </div>
      )}

      {/* Vignetta inferiore discreta per garantire leggibilità della pillola flottante */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-black/75 via-black/30 to-transparent" />
    </div>
  );
};
