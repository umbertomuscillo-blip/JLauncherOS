export interface LyricLine {
  id: string;
  timeMs: number;
  text: string;
}

export type KaraokeLayoutMode = 'off' | 'split' | 'center' | 'zen';

interface LRCLIBResponse {
  syncedLyrics?: string;
}

const lyricsCache = new Map<string, LyricLine[]>();

export function cleanTrackTitle(title: string): string {
  if (!title) return '';
  return title
    .replace(/\s*\(feat\..*?\)/gi, '')
    .replace(/\s*\(ft\..*?\)/gi, '')
    .replace(/\s*\(with.*?\)/gi, '')
    .replace(/\s*\[feat\..*?\]/gi, '')
    .replace(/\s*\[ft\..*?\]/gi, '')
    .replace(/\s*-\s*(radio edit|original mix|club mix|extended mix|remastered|remaster|live).*/gi, '')
    .replace(/\s*\((radio edit|club mix|original mix|extended mix|vinyl edition)\)/gi, '')
    .trim();
}

export function parseLrc(lrcText: string): LyricLine[] {
  if (!lrcText) return [];
  const lines = lrcText.split(/\r?\n/);
  const result: LyricLine[] = [];
  const timeRegex = /\[(\d{1,3}):(\d{2})(?:\.(\d{1,3}))?\](.*)/;

  for (let i = 0; i < lines.length; i++) {
    const lineRaw = lines[i];
    if (!lineRaw) continue;
    const trimmed = lineRaw.trim();
    const match = trimmed.match(timeRegex);
    if (!match || !match[1] || !match[2]) continue;
    const minutes = parseInt(match[1], 10);
    const seconds = parseInt(match[2], 10);
    const rawFrac = match[3] || '0';
    const fracMs =
      rawFrac.length === 1
        ? parseInt(rawFrac, 10) * 100
        : rawFrac.length === 2
        ? parseInt(rawFrac, 10) * 10
        : parseInt(rawFrac.slice(0, 3), 10);
    const timeMs = minutes * 60_000 + seconds * 1000 + fracMs;
    const text = (match[4] ?? '').trim();
    if (text.length > 0) {
      result.push({
        id: `lrc-${i}-${timeMs}`,
        timeMs,
        text,
      });
    }
  }

  return result.sort((a, b) => a.timeMs - b.timeMs);
}

export function findActiveLyricIndex(lyrics: LyricLine[], positionMs: number): number {
  if (lyrics.length === 0) return -1;
  let active = -1;
  for (let i = 0; i < lyrics.length; i++) {
    const line = lyrics[i];
    if (line && line.timeMs <= positionMs) {
      active = i;
    } else {
      break;
    }
  }
  return active;
}

export async function fetchSyncedLyrics(
  trackName: string,
  artistName: string,
  albumName?: string,
  durationSecs?: number,
  signal?: AbortSignal,
): Promise<LyricLine[]> {
  if (!trackName.trim() || !artistName.trim()) return [];
  const cacheKey = `${artistName.toLowerCase()}::${trackName.toLowerCase()}`;
  const cached = lyricsCache.get(cacheKey);
  if (cached) return cached;

  const cleanedTitle = cleanTrackTitle(trackName);

  const tryParseAndCache = (synced?: string): LyricLine[] | null => {
    if (!synced) return null;
    const parsed = parseLrc(synced);
    if (parsed.length > 0) {
      lyricsCache.set(cacheKey, parsed);
      return parsed;
    }
    return null;
  };

  try {
    const exactParams = new URLSearchParams({
      track_name: cleanedTitle || trackName,
      artist_name: artistName,
    });
    if (albumName) exactParams.set('album_name', albumName);
    if (durationSecs && durationSecs > 0) {
      exactParams.set('duration', Math.round(durationSecs).toString());
    }
    const res = await fetch(`https://lrclib.net/api/get?${exactParams.toString()}`, { signal });
    if (res.ok) {
      const data: LRCLIBResponse = await res.json();
      const hit = tryParseAndCache(data.syncedLyrics);
      if (hit) return hit;
    }
  } catch (err) {
    if ((err as Error)?.name === 'AbortError') return [];
  }

  try {
    const searchParams = new URLSearchParams({
      q: `${cleanedTitle || trackName} ${artistName}`,
    });
    const res = await fetch(`https://lrclib.net/api/search?${searchParams.toString()}`, { signal });
    if (res.ok) {
      const items: LRCLIBResponse[] = await res.json();
      if (Array.isArray(items)) {
        for (const item of items) {
          const hit = tryParseAndCache(item.syncedLyrics);
          if (hit) return hit;
        }
      }
    }
  } catch {
    // Graceful offline fallback
  }

  return [];
}
