import React, { useEffect, useRef, useState } from 'react';

export interface AnimatedCoverProps {
  staticUrl?: string;
  animatedUrl?: string | null;
  alt: string;
  /** Quando false, il tag <video> viene smontato e la VRAM/VideoToolbox viene rilasciata subito. */
  active: boolean;
  /** Sincronizza play/pause del video con lo stato della traccia audio. */
  isPlaying: boolean;
  className?: string;
  imgClassName?: string;
  imgStyle?: React.CSSProperties;
  videoStyle?: React.CSSProperties;
  draggable?: boolean;
}

/**
 * Rilascia in modo esplicito i buffer AVFoundation / VideoToolbox di un elemento <video>
 * su WKWebView macOS per prevenire memory leak e consumo GPU in background.
 */
export function releaseVideoElement(video: HTMLVideoElement | null): void {
  if (!video) return;
  try {
    if (typeof video.pause === 'function') {
      video.pause();
    }
    video.removeAttribute('src');
    if (typeof video.load === 'function') {
      video.load();
    }
  } catch {
    // Ignora errori di ambiente test/jsdom
  }
}

/**
 * Visualizzatore cover ibrido statico + Apple Music Motion (.m3u8 nativo su WKWebView macOS).
 * Mostra sempre l'immagine statica sotto e fa cross-fade sul video solo a decodifica avviata.
 */
export const AnimatedCover: React.FC<AnimatedCoverProps> = ({
  staticUrl,
  animatedUrl,
  alt,
  active,
  isPlaying,
  className = 'relative h-full w-full overflow-hidden',
  imgClassName = 'h-full w-full object-cover',
  imgStyle,
  videoStyle,
  draggable = false,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [videoReady, setVideoReady] = useState(false);
  const [videoFailed, setVideoFailed] = useState(false);

  const shouldRenderVideo = Boolean(active && animatedUrl && !videoFailed);

  // Reset stato ad ogni cambio URL animato
  useEffect(() => {
    setVideoReady(false);
    setVideoFailed(false);
  }, [animatedUrl, active]);

  // Sincronizza play/pause del video con la riproduzione musicale
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !shouldRenderVideo) return;
    if (isPlaying) {
      const p = video.play?.();
      if (p && typeof p.catch === 'function') {
        p.catch(() => {
          // Autoplay bloccato o interrotto: resta visibile la cover statica
        });
      }
    } else if (typeof video.pause === 'function') {
      video.pause();
    }
  }, [isPlaying, shouldRenderVideo, animatedUrl]);

  // Cleanup rigoroso VRAM/GPU su unmount, disattivazione o cambio URL
  useEffect(() => {
    const video = videoRef.current;
    return () => {
      releaseVideoElement(video);
    };
  }, [animatedUrl, shouldRenderVideo]);

  return (
    <div className={className}>
      {staticUrl && (
        <img
          src={staticUrl}
          alt={alt}
          draggable={draggable}
          className={imgClassName}
          style={imgStyle}
        />
      )}

      {shouldRenderVideo && animatedUrl && (
        <video
          ref={videoRef}
          src={animatedUrl}
          autoPlay={isPlaying}
          loop
          muted
          playsInline
          preload="metadata"
          onPlaying={() => setVideoReady(true)}
          onEnded={(e) => {
            const v = e.currentTarget;
            v.currentTime = 0;
            if (isPlaying) {
              v.play?.().catch(() => {});
            }
          }}
          onError={() => {
            setVideoReady(false);
            setVideoFailed(true);
          }}
          className={`pointer-events-none absolute inset-0 h-full w-full object-cover transition-opacity duration-300 ${
            videoReady ? 'opacity-100' : 'opacity-0'
          }`}
          style={videoStyle}
        />
      )}
    </div>
  );
};
