import { useEffect, useRef, useState } from 'react';
import { resolveAnimatedArtwork } from '@/services/tauriBridge';
import {
  ANIMATED_COVERS_PREF_KEY,
  usePreferencesStore,
} from '@/stores/usePreferencesStore';

const sessionCache = new Map<string, string | null>();
const inFlightRequests = new Map<string, Promise<string | null>>();

export function buildArtworkCacheKey(
  artist?: string,
  album?: string,
  title?: string,
): string | null {
  const a = (artist ?? '').trim().toLowerCase();
  const alb = (album ?? '').trim().toLowerCase();
  const t = (title ?? '').trim().toLowerCase();
  if (!a && !alb && !t) return null;
  if (alb) return `${a}::${alb}`;
  return `${a}::track::${t}`;
}

export function clearAnimatedArtworkSessionCache(): void {
  sessionCache.clear();
  inFlightRequests.clear();
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export interface UseAnimatedArtworkOptions {
  artist?: string;
  album?: string;
  title?: string;
  enabled?: boolean;
}

export interface UseAnimatedArtworkState {
  animatedUrl: string | null;
  isLoading: boolean;
}

/**
 * Risolve l'URL HLS `.m3u8` (Apple Music Motion Art) per l'album corrente
 * con deduplicazione in-flight, cache di sessione e guardia anti-race-condition.
 */
export function useAnimatedArtwork({
  artist,
  album,
  title,
  enabled = true,
}: UseAnimatedArtworkOptions): UseAnimatedArtworkState {
  const prefEnabled = usePreferencesStore(
    (s) => s.prefs[ANIMATED_COVERS_PREF_KEY] !== false,
  );
  const shouldFetch = enabled && prefEnabled && !prefersReducedMotion();

  const key = buildArtworkCacheKey(artist, album, title);
  const [animatedUrl, setAnimatedUrl] = useState<string | null>(() =>
    shouldFetch && key && sessionCache.has(key) ? (sessionCache.get(key) ?? null) : null,
  );
  const [isLoading, setIsLoading] = useState(false);
  const requestIdRef = useRef(0);

  useEffect(() => {
    requestIdRef.current += 1;
    const reqId = requestIdRef.current;

    if (!shouldFetch || !key) {
      setAnimatedUrl(null);
      setIsLoading(false);
      return;
    }

    if (sessionCache.has(key)) {
      setAnimatedUrl(sessionCache.get(key) ?? null);
      setIsLoading(false);
      return;
    }

    setAnimatedUrl(null);
    setIsLoading(true);

    let promise = inFlightRequests.get(key);
    if (!promise) {
      promise = resolveAnimatedArtwork(
        (artist ?? '').trim(),
        (album ?? '').trim(),
        (title ?? '').trim(),
      )
        .then((res) => {
          const url = res?.animatedUrl ?? null;
          sessionCache.set(key, url);
          return url;
        })
        .catch(() => null)
        .finally(() => {
          inFlightRequests.delete(key);
        });
      inFlightRequests.set(key, promise);
    }

    void promise.then((url) => {
      if (requestIdRef.current !== reqId) {
        return; // Guardia anti-race-condition su skip veloce
      }
      setAnimatedUrl(url);
      setIsLoading(false);
    });
  }, [shouldFetch, key, artist, album, title]);

  return { animatedUrl, isLoading };
}
