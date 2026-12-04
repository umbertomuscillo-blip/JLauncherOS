export interface LyricWord {
  text: string;
  startMs: number;
  endMs: number;
}

export interface LyricLine {
  id: string;
  timeMs: number;
  text: string;
  words?: LyricWord[];
}

export type KaraokeLayoutMode = 'off' | 'split' | 'center' | 'zen';

export type LyricsStatus =
  | 'idle'
  | 'loading'
  | 'synced_words'
  | 'synced_lines'
  | 'plain'
  | 'unavailable_mashup'
  | 'unavailable';

export interface LyricsFetchResult {
  lines: LyricLine[];
  status: LyricsStatus;
  provider?: 'lrclib' | 'lyricsplus';
  hasWordTiming: boolean;
}

export interface LRCLIBSearchItem {
  id?: number;
  trackName?: string;
  artistName?: string;
  albumName?: string;
  duration?: number;
  syncedLyrics?: string;
  plainLyrics?: string;
}

const detailedCache = new Map<string, LyricsFetchResult>();
export const DURATION_GUARD_SECS = 5.0;
export const DURATION_GUARD_TRANSITION_SECS = 45.0;

export function isMashupOrMedley(title: string, artist: string): boolean {
  const combined = `${title} ${artist}`.toLowerCase();
  if (/\b(mashup|medley|megamix|bootleg|continuous mix|dj mix)\b/i.test(combined)) {
    return true;
  }
  if (/\s\/\s|\s+vs\.?\s+|\s+[x×]\s+(?=.*\s\/\s)/i.test(title)) {
    return true;
  }
  return false;
}

export function normalizeArtistName(artist: string): string {
  if (!artist) return '';
  const primary = artist.split(/\s*(?:,|&|feat\.|ft\.|with|×| x )\s*/i)[0] ?? artist;
  return primary.trim();
}

export function cleanTrackTitle(title: string): string {
  if (!title) return '';
  return title
    .replace(/\s*\(feat\..*?\)/gi, '')
    .replace(/\s*\(ft\..*?\)/gi, '')
    .replace(/\s*\(with.*?\)/gi, '')
    .replace(/\s*\[feat\..*?\]/gi, '')
    .replace(/\s*\[ft\..*?\]/gi, '')
    .replace(/\s*\[(official.*?|lyric.*?|audio|hd|4k)\]/gi, '')
    .replace(/\s*-\s*(radio edit|original mix|club mix|extended mix|remastered|remaster|live|deluxe.*).*/gi, '')
    .replace(/\s*\((radio edit|club mix|original mix|extended mix|vinyl edition|remastered.*|deluxe.*)\)/gi, '')
    .trim();
}

function parseTimestampToMs(minStr: string, secStr: string, fracStr?: string): number {
  const minutes = parseInt(minStr, 10);
  const seconds = parseInt(secStr, 10);
  const rawFrac = fracStr || '0';
  const fracMs =
    rawFrac.length === 1
      ? parseInt(rawFrac, 10) * 100
      : rawFrac.length === 2
      ? parseInt(rawFrac, 10) * 10
      : parseInt(rawFrac.slice(0, 3), 10);
  return minutes * 60_000 + seconds * 1000 + fracMs;
}

function parseEnhancedWords(rawBody: string, lineStartMs: number): { cleanText: string; words?: LyricWord[] } {
  const wordTagRegex = /<(\d{1,3}):(\d{2})(?:\.(\d{1,3}))?>\s*([^<]+)/g;
  const matches = Array.from(rawBody.matchAll(wordTagRegex));
  if (matches.length === 0) {
    return { cleanText: rawBody.trim() };
  }

  const words: LyricWord[] = [];
  for (let i = 0; i < matches.length; i++) {
    const m = matches[i]!;
    const startMs = parseTimestampToMs(m[1]!, m[2]!, m[3]);
    const token = (m[4] ?? '').trim();
    if (!token) continue;
    const nextMatch = matches[i + 1];
    const endMs = nextMatch
      ? parseTimestampToMs(nextMatch[1]!, nextMatch[2]!, nextMatch[3])
      : Math.max(startMs + 450, lineStartMs + 2800);
    words.push({
      text: token,
      startMs,
      endMs: Math.max(startMs + 80, endMs),
    });
  }

  if (words.length === 0) {
    return { cleanText: rawBody.replace(/<[^>]+>/g, '').trim() };
  }
  return {
    cleanText: words.map((w) => w.text).join(' '),
    words,
  };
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
    const timeMs = parseTimestampToMs(match[1], match[2], match[3]);
    const rawBody = (match[4] ?? '').trim();
    if (!rawBody) continue;
    const { cleanText, words } = parseEnhancedWords(rawBody, timeMs);
    if (cleanText.length > 0) {
      result.push({
        id: `lrc-${i}-${timeMs}`,
        timeMs,
        text: cleanText,
        ...(words ? { words } : {}),
      });
    }
  }

  return result.sort((a, b) => a.timeMs - b.timeMs);
}

export function scoreLrclibCandidate(
  item: LRCLIBSearchItem,
  targetTitle: string,
  targetArtist: string,
  durationSecs?: number,
  allowTransitionFallback = false,
): number {
  if (!item.syncedLyrics) return -1;
  const maxDelta = allowTransitionFallback ? DURATION_GUARD_TRANSITION_SECS : DURATION_GUARD_SECS;
  if (durationSecs && durationSecs > 0 && typeof item.duration === 'number' && item.duration > 0) {
    if (Math.abs(item.duration - durationSecs) > maxDelta) {
      return -1;
    }
  }

  let score = 0;
  const candTitle = cleanTrackTitle(item.trackName ?? '').toLowerCase();
  const candArtist = normalizeArtistName(item.artistName ?? '').toLowerCase();
  const normTitle = targetTitle.toLowerCase();
  const normArtist = targetArtist.toLowerCase();

  if (candTitle === normTitle) score += 60;
  else if (candTitle.includes(normTitle) || normTitle.includes(candTitle)) score += 30;
  else return -1;

  if (candArtist === normArtist) score += 40;
  else if (candArtist.includes(normArtist) || normArtist.includes(candArtist)) score += 20;
  else if (allowTransitionFallback) return -1;

  if (durationSecs && durationSecs > 0 && typeof item.duration === 'number' && item.duration > 0) {
    const delta = Math.abs(item.duration - durationSecs);
    score += allowTransitionFallback ? Math.max(0, 12 - delta * 0.25) : Math.max(0, 15 - delta * 3);
  }
  return score;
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

async function fetchFromLyricsPlus(
  title: string,
  artist: string,
  durationSecs?: number,
  signal?: AbortSignal,
): Promise<LyricLine[] | null> {
  try {
    const params = new URLSearchParams({ title, artist });
    if (durationSecs && durationSecs > 0) {
      params.set('duration', Math.round(durationSecs).toString());
    }
    const res = await fetch(`https://lyricsplus.binimum.org/v2/lyrics/get?${params.toString()}`, { signal });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      lyrics?: Array<{
        time?: number;
        duration?: number;
        text?: string;
        syllabus?: Array<{ time?: number; duration?: number; text?: string }>;
      }>;
    };
    if (!Array.isArray(data?.lyrics) || data.lyrics.length === 0) return null;

    const lines: LyricLine[] = [];
    for (let i = 0; i < data.lyrics.length; i++) {
      const item = data.lyrics[i];
      if (!item || typeof item.time !== 'number') continue;
      const text = (item.text ?? '').trim();
      if (!text) continue;

      let words: LyricWord[] | undefined;
      if (Array.isArray(item.syllabus) && item.syllabus.length > 0) {
        const parsedWords: LyricWord[] = [];
        for (const syl of item.syllabus) {
          const wText = (syl.text ?? '').trim();
          if (!wText || typeof syl.time !== 'number') continue;
          const startMs = Math.max(0, Math.round(syl.time));
          const endMs = startMs + Math.max(80, Math.round(syl.duration ?? 250));
          parsedWords.push({ text: wText, startMs, endMs });
        }
        if (parsedWords.length > 0) words = parsedWords;
      }

      lines.push({
        id: `lp-${i}-${Math.round(item.time)}`,
        timeMs: Math.max(0, Math.round(item.time)),
        text,
        ...(words ? { words } : {}),
      });
    }

    return lines.length > 0 ? lines.sort((a, b) => a.timeMs - b.timeMs) : null;
  } catch {
    return null;
  }
}

export async function fetchSyncedLyricsDetailed(
  trackName: string,
  artistName: string,
  albumName?: string,
  durationSecs?: number,
  signal?: AbortSignal,
): Promise<LyricsFetchResult> {
  if (!trackName.trim() || !artistName.trim()) {
    return { lines: [], status: 'unavailable', hasWordTiming: false };
  }

  const mashup = isMashupOrMedley(trackName, artistName);
  const durKey = durationSecs && durationSecs > 0 ? Math.round(durationSecs) : 0;
  const cacheKey = `${artistName.toLowerCase()}::${trackName.toLowerCase()}::${durKey}`;
  const cached = detailedCache.get(cacheKey);
  if (cached) return cached;

  const cleanedTitle = cleanTrackTitle(trackName) || trackName.trim();
  const primaryArtist = normalizeArtistName(artistName) || artistName.trim();

  const buildResult = (
    lines: LyricLine[],
    provider: 'lrclib' | 'lyricsplus',
  ): LyricsFetchResult => {
    const hasWordTiming = lines.some((l) => Boolean(l.words && l.words.length > 0));
    const result: LyricsFetchResult = {
      lines,
      status: hasWordTiming ? 'synced_words' : 'synced_lines',
      provider,
      hasWordTiming,
    };
    detailedCache.set(cacheKey, result);
    return result;
  };

  // 1. LRCLIB exact get (con durata)
  try {
    const exactParams = new URLSearchParams({
      track_name: cleanedTitle,
      artist_name: primaryArtist,
    });
    if (albumName) exactParams.set('album_name', albumName);
    if (durationSecs && durationSecs > 0) {
      exactParams.set('duration', Math.round(durationSecs).toString());
    }
    const res = await fetch(`https://lrclib.net/api/get?${exactParams.toString()}`, { signal });
    if (res.ok) {
      const data: LRCLIBSearchItem = await res.json();
      if (data.syncedLyrics) {
        const parsed = parseLrc(data.syncedLyrics);
        if (parsed.length > 0) {
          return buildResult(parsed, 'lrclib');
        }
      }
    }
  } catch (err) {
    if ((err as Error)?.name === 'AbortError') {
      return { lines: [], status: 'idle', hasWordTiming: false };
    }
  }

  // 2. LyricsPlus word-level (skip sui mashup senza durata o se abortito)
  if (!mashup) {
    const lpLines = await fetchFromLyricsPlus(cleanedTitle, primaryArtist, durationSecs, signal);
    if (lpLines && lpLines.length > 0) {
      return buildResult(lpLines, 'lyricsplus');
    }
  }

  // 3. LRCLIB search con Duration Guard (±5s) e fallback elastico per brani con transizioni/crossfade (#5)
  try {
    const searchParams = new URLSearchParams({
      q: `${cleanedTitle} ${primaryArtist}`,
    });
    const res = await fetch(`https://lrclib.net/api/search?${searchParams.toString()}`, { signal });
    if (res.ok) {
      const items: LRCLIBSearchItem[] = await res.json();
      if (Array.isArray(items) && items.length > 0) {
        let bestItem: LRCLIBSearchItem | null = null;
        let bestScore = -1;
        for (const item of items) {
          const score = scoreLrclibCandidate(item, cleanedTitle, primaryArtist, durationSecs, false);
          if (score > bestScore) {
            bestScore = score;
            bestItem = item;
          }
        }
        // Pass 2: se la durata del brano è accorciata da crossfade/transizioni, usa il fallback fino a ±45s
        if ((!bestItem || bestScore <= 0) && !mashup) {
          for (const item of items) {
            const score = scoreLrclibCandidate(item, cleanedTitle, primaryArtist, durationSecs, true);
            if (score > bestScore) {
              bestScore = score;
              bestItem = item;
            }
          }
        }
        if (bestItem?.syncedLyrics && bestScore > 0) {
          const parsed = parseLrc(bestItem.syncedLyrics);
          if (parsed.length > 0) {
            return buildResult(parsed, 'lrclib');
          }
        }
      }
    }
  } catch {
    // Graceful offline fallback
  }

  const fallback: LyricsFetchResult = {
    lines: [],
    status: mashup ? 'unavailable_mashup' : 'unavailable',
    hasWordTiming: false,
  };
  detailedCache.set(cacheKey, fallback);
  return fallback;
}

export async function fetchSyncedLyrics(
  trackName: string,
  artistName: string,
  albumName?: string,
  durationSecs?: number,
  signal?: AbortSignal,
): Promise<LyricLine[]> {
  const res = await fetchSyncedLyricsDetailed(trackName, artistName, albumName, durationSecs, signal);
  return res.lines;
}

export interface WordTimingState {
  words: string[];
  activeWordIndex: number;
  wordProgress: number;
  isExact: boolean;
}

/**
 * Risolve il timing parola-per-parola usando i timestamp reali (Enhanced LRC / LyricsPlus)
 * quando disponibili, oppure la stima pesata come fallback.
 */
export function estimateWordTimings(
  lyrics: LyricLine[],
  lineIndex: number,
  positionMs: number,
): WordTimingState {
  const line = lyrics[lineIndex];
  if (!line) return { words: [], activeWordIndex: -1, wordProgress: 0, isExact: false };

  if (line.words && line.words.length > 0) {
    const words = line.words.map((w) => w.text);
    for (let i = 0; i < line.words.length; i++) {
      const w = line.words[i]!;
      if (positionMs < w.startMs) {
        return { words, activeWordIndex: Math.max(0, i - 1), wordProgress: 0, isExact: true };
      }
      if (positionMs >= w.startMs && positionMs <= w.endMs) {
        const span = Math.max(80, w.endMs - w.startMs);
        const wordProgress = Math.min(1, Math.max(0, (positionMs - w.startMs) / span));
        return { words, activeWordIndex: i, wordProgress, isExact: true };
      }
    }
    return { words, activeWordIndex: words.length - 1, wordProgress: 1, isExact: true };
  }

  const words = line.text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return { words: [], activeWordIndex: -1, wordProgress: 0, isExact: false };
  if (words.length === 1) return { words, activeWordIndex: 0, wordProgress: 1, isExact: false };

  const nextLine = lyrics[lineIndex + 1];
  const rawSpan = nextLine ? nextLine.timeMs - line.timeMs : 3600;
  const spanMs = Math.max(900, Math.min(6500, rawSpan));
  const elapsed = Math.max(0, positionMs - line.timeMs);

  const weights = words.map((w) => Math.max(2, w.length));
  const totalWeight = weights.reduce((acc, w) => acc + w, 0);

  let accTime = 0;
  for (let i = 0; i < words.length; i++) {
    const wordDuration = (weights[i]! / totalWeight) * spanMs;
    if (elapsed < accTime + wordDuration || i === words.length - 1) {
      const wordProgress = Math.min(1, Math.max(0, (elapsed - accTime) / Math.max(80, wordDuration)));
      return { words, activeWordIndex: i, wordProgress, isExact: false };
    }
    accTime += wordDuration;
  }

  return { words, activeWordIndex: words.length - 1, wordProgress: 1, isExact: false };
}
