import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { useSystemMediaStore, retainMediaSubscription } from '@/stores/useSystemMediaStore';
import { useInterpolatedPlayback } from '@/hooks/useInterpolatedPlayback';
import {
  mediaNextTrack,
  mediaPlayPause,
  mediaPreviousTrack,
  mediaSeek,
} from '@/services/tauriBridge';
import { useDominantColors } from './useDominantColors';
import {
  fetchSyncedLyricsDetailed,
  type LyricLine,
  type LyricsStatus,
} from './lrclib';
import type { VoxelColorHarmony, VoxelVerseStyleId } from './voxelVerseThemes';
import { VinylDeck2D } from './VinylDeck2D';
import { CoverStage } from './CoverStage';
import { LyricsViewport } from './LyricsViewport';
import { FloatingPlayerPill } from './FloatingPlayerPill';

export interface VinylTurntableStudioProps {
  onClose: () => void;
}

interface LocalAudioTrack {
  objectUrl: string;
  title: string;
  artist: string;
  durationSecs: number;
  positionSecs: number;
  isPlaying: boolean;
  syncedAtClientMs: number;
}

const SHOW_VINYL_KEY = 'jlauncher.music.showVinyl';
const SHOW_COVER_KEY = 'jlauncher.music.showCover';
const SHOW_LYRICS_KEY = 'jlauncher.music.showLyrics';
const SHOW_BLURRED_COVER_KEY = 'jlauncher.music.blurredCoverLayer';
const LYRIC_STYLE_KEY = 'jlauncher.music.voxelStyle';
const LYRIC_HARMONY_KEY = 'jlauncher.music.voxelHarmony';

function readStored<T extends string>(key: string, fallback: T): T {
  try {
    const val = localStorage.getItem(key);
    return (val as T) || fallback;
  } catch {
    return fallback;
  }
}

function readStoredBool(key: string, fallback: boolean): boolean {
  try {
    const val = localStorage.getItem(key);
    if (val === 'true') return true;
    if (val === 'false') return false;
    return fallback;
  } catch {
    return fallback;
  }
}

export const VinylTurntableStudio: React.FC<VinylTurntableStudioProps> = ({ onClose }) => {
  const mediaInfo = useSystemMediaStore((s) => s.mediaInfo);
  const syncedAtClientMs = useSystemMediaStore((s) => s.syncedAtClientMs);
  const refreshNow = useSystemMediaStore((s) => s.refreshNow);

  const [showVinyl, setShowVinyl] = useState<boolean>(() =>
    readStoredBool(SHOW_VINYL_KEY, true),
  );
  const [showCover, setShowCover] = useState<boolean>(() =>
    readStoredBool(SHOW_COVER_KEY, false),
  );
  const [showLyrics, setShowLyrics] = useState<boolean>(() =>
    readStoredBool(SHOW_LYRICS_KEY, false),
  );
  const [blurredCoverLayer, setBlurredCoverLayer] = useState<boolean>(() =>
    readStoredBool(SHOW_BLURRED_COVER_KEY, true),
  );
  const [styleId, setStyleId] = useState<VoxelVerseStyleId>(() =>
    readStored<VoxelVerseStyleId>(LYRIC_STYLE_KEY, 'ship'),
  );
  const [harmony, setHarmony] = useState<VoxelColorHarmony>(() =>
    readStored<VoxelColorHarmony>(LYRIC_HARMONY_KEY, 'source_match'),
  );
  const [lyricsSettingsOpen, setLyricsSettingsOpen] = useState(false);
  const [offsetMs, setOffsetMs] = useState(0);

  // Stato drag & drop audio locale
  const [localTrack, setLocalTrack] = useState<LocalAudioTrack | null>(null);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  // Stato Lyrics Engine
  const [lyrics, setLyrics] = useState<LyricLine[]>([]);
  const [lyricsStatus, setLyricsStatus] = useState<LyricsStatus>('idle');
  const [hasWordTiming, setHasWordTiming] = useState(false);

  useEffect(() => {
    const release = retainMediaSubscription();
    void refreshNow(true);
    return () => release();
  }, [refreshNow]);

  useEffect(() => {
    if (showLyrics && !localTrack) {
      void refreshNow(true);
    }
  }, [showLyrics, localTrack, refreshNow]);

  useEffect(() => {
    try {
      localStorage.setItem(SHOW_VINYL_KEY, String(showVinyl));
      localStorage.setItem(SHOW_COVER_KEY, String(showCover));
      localStorage.setItem(SHOW_LYRICS_KEY, String(showLyrics));
      localStorage.setItem(SHOW_BLURRED_COVER_KEY, String(blurredCoverLayer));
      localStorage.setItem(LYRIC_STYLE_KEY, styleId);
      localStorage.setItem(LYRIC_HARMONY_KEY, harmony);
    } catch {
      // ignore storage quota errors
    }
  }, [showVinyl, showCover, showLyrics, blurredCoverLayer, styleId, harmony]);

  // Cleanup URL blob locale alla chiusura
  useEffect(() => {
    return () => {
      if (localTrack?.objectUrl) {
        URL.revokeObjectURL(localTrack.objectUrl);
      }
      if (audioRef.current) {
        audioRef.current.pause();
      }
    };
  }, [localTrack]);

  // Esc per chiudere
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (lyricsSettingsOpen) setLyricsSettingsOpen(false);
        else onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, lyricsSettingsOpen]);

  const activeTitle = localTrack ? localTrack.title : (mediaInfo?.title ?? '');
  const activeArtist = localTrack ? localTrack.artist : (mediaInfo?.artist ?? '');
  const activeAlbum = localTrack ? '' : (mediaInfo?.album ?? '');
  const activeArtwork = localTrack ? undefined : (mediaInfo?.artworkUrl ?? undefined);
  const activeDuration = localTrack ? localTrack.durationSecs : (mediaInfo?.durationSecs ?? 0);
  const activeBasePos = localTrack ? localTrack.positionSecs : (mediaInfo?.positionSecs ?? 0);
  const activeIsPlaying = localTrack
    ? localTrack.isPlaying
    : mediaInfo?.state === 'playing';
  const activeSyncMs = localTrack ? localTrack.syncedAtClientMs : syncedAtClientMs;
  const hasTrack = Boolean(activeTitle.trim());

  const palette = useDominantColors(activeArtwork);

  // Interpolazione 120 FPS (massima precisione quando i testi sono visibili)
  const playback = useInterpolatedPlayback({
    basePositionSecs: activeBasePos,
    durationSecs: activeDuration,
    isPlaying: activeIsPlaying,
    syncedAtClientMs: activeSyncMs,
    intervalMs: showLyrics ? 0 : 120,
  });

  // Fetch Lyrics automatico su cambio traccia
  useEffect(() => {
    if (!activeTitle.trim() || !activeArtist.trim()) {
      setLyrics([]);
      setLyricsStatus('idle');
      setHasWordTiming(false);
      return;
    }

    const controller = new AbortController();
    setLyricsStatus('loading');
    setOffsetMs(0);

    void fetchSyncedLyricsDetailed(
      activeTitle,
      activeArtist,
      activeAlbum || undefined,
      activeDuration > 0 ? activeDuration : undefined,
      controller.signal,
    ).then((res) => {
      if (controller.signal.aborted) return;
      setLyrics(res.lines);
      setLyricsStatus(res.status);
      setHasWordTiming(res.hasWordTiming);
    });

    return () => controller.abort();
  }, [activeTitle, activeArtist, activeAlbum, activeDuration]);

  const handleClearLocalAudio = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    if (localTrack?.objectUrl) {
      URL.revokeObjectURL(localTrack.objectUrl);
    }
    setLocalTrack(null);
  }, [localTrack]);

  const handleDropAudioFile = useCallback((file: File) => {
    const validExt = /\.(mp3|m4a|wav|flac|ogg|aac)$/i.test(file.name);
    if (!validExt && !file.type.startsWith('audio/')) return;

    if (audioRef.current) {
      audioRef.current.pause();
    }
    const objectUrl = URL.createObjectURL(file);
    const audio = new Audio(objectUrl);
    audioRef.current = audio;

    const cleanName = file.name.replace(/\.[^.]+$/, '');
    const parts = cleanName.split(/\s*-\s*/);
    const artist = parts.length > 1 ? parts[0]!.trim() : 'File Locale';
    const title = parts.length > 1 ? parts.slice(1).join(' - ').trim() : cleanName;

    audio.addEventListener('loadedmetadata', () => {
      setLocalTrack((prev) =>
        prev && prev.objectUrl === objectUrl
          ? { ...prev, durationSecs: Number.isFinite(audio.duration) ? audio.duration : 0 }
          : prev,
      );
    });
    audio.addEventListener('ended', () => {
      setLocalTrack((prev) =>
        prev && prev.objectUrl === objectUrl
          ? { ...prev, isPlaying: false, positionSecs: 0, syncedAtClientMs: performance.now() }
          : prev,
      );
    });

    void audio.play().catch((err) => {
      console.warn('[MusicStudio] Riproduzione file locale bloccata:', err);
    });

    setLocalTrack({
      objectUrl,
      title,
      artist,
      durationSecs: 0,
      positionSecs: 0,
      isPlaying: true,
      syncedAtClientMs: performance.now(),
    });
  }, []);

  const handlePlayPause = useCallback(async () => {
    if (localTrack && audioRef.current) {
      const audio = audioRef.current;
      if (localTrack.isPlaying) {
        audio.pause();
        setLocalTrack({
          ...localTrack,
          isPlaying: false,
          positionSecs: audio.currentTime,
          syncedAtClientMs: performance.now(),
        });
      } else {
        await audio.play().catch(() => {});
        setLocalTrack({
          ...localTrack,
          isPlaying: true,
          positionSecs: audio.currentTime,
          syncedAtClientMs: performance.now(),
        });
      }
      return;
    }

    await mediaPlayPause();
    setTimeout(() => void refreshNow(), 120);
  }, [localTrack, refreshNow]);

  const handlePrev = useCallback(async () => {
    if (localTrack && audioRef.current) {
      audioRef.current.currentTime = 0;
      setLocalTrack({ ...localTrack, positionSecs: 0, syncedAtClientMs: performance.now() });
      return;
    }
    await mediaPreviousTrack();
    setTimeout(() => void refreshNow(), 180);
  }, [localTrack, refreshNow]);

  const handleNext = useCallback(async () => {
    if (localTrack) return;
    await mediaNextTrack();
    setTimeout(() => void refreshNow(), 180);
  }, [localTrack, refreshNow]);

  const handleSeekSecs = useCallback(
    async (secs: number) => {
      const clamped = Math.max(0, activeDuration > 0 ? Math.min(secs, activeDuration) : secs);
      if (localTrack && audioRef.current) {
        audioRef.current.currentTime = clamped;
        setLocalTrack({
          ...localTrack,
          positionSecs: clamped,
          syncedAtClientMs: performance.now(),
        });
        return;
      }
      await mediaSeek(clamped);
      setTimeout(() => void refreshNow(), 120);
    },
    [localTrack, activeDuration, refreshNow],
  );

  const dragHandlers = useMemo(
    () => ({
      onDragOver: (e: React.DragEvent<HTMLDivElement>) => {
        e.preventDefault();
        setIsDraggingFile(true);
      },
      onDragLeave: () => setIsDraggingFile(false),
      onDrop: (e: React.DragEvent<HTMLDivElement>) => {
        e.preventDefault();
        setIsDraggingFile(false);
        const file = e.dataTransfer.files?.[0];
        if (file) handleDropAudioFile(file);
      },
    }),
    [handleDropAudioFile],
  );

  const handleToggleVinyl = useCallback(() => {
    setShowVinyl((prev) => {
      if (prev) {
        if (!showCover && !showLyrics) return true;
        return false;
      }
      setShowCover(false);
      return true;
    });
  }, [showCover, showLyrics]);

  const handleToggleCover = useCallback(() => {
    setShowCover((prev) => {
      if (prev) {
        if (!showVinyl && !showLyrics) return true;
        return false;
      }
      setShowVinyl(false);
      return true;
    });
  }, [showVinyl, showLyrics]);

  const handleToggleLyrics = useCallback(() => {
    setShowLyrics((prev) => {
      if (prev) {
        if (!showVinyl && !showCover) return true;
        setLyricsSettingsOpen(false);
        return false;
      }
      return true;
    });
  }, [showVinyl, showCover]);

  const isSplitVinylLyrics = showVinyl && showLyrics;
  const isSplitCoverLyrics = !showVinyl && showCover && showLyrics;

  return (
    <div
      {...dragHandlers}
      className="fixed inset-0 z-50 flex flex-col items-center justify-center overflow-hidden bg-[#07080d]"
    >
      {/* Pulsante chiusura minimale in alto a destra (stile LaunchMeApp) */}
      <button
        type="button"
        onClick={onClose}
        aria-label="Chiudi Music Studio"
        className="absolute right-5 top-5 z-50 flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-black/45 text-white/75 backdrop-blur-xl transition hover:bg-white/20 hover:text-white"
      >
        <X className="h-4 w-4" />
      </button>

      {/* Drag & drop overlay invisibile finché non trascini un file */}
      {isDraggingFile && (
        <div className="pointer-events-none absolute inset-0 z-50 flex items-center justify-center border-2 border-dashed border-white/50 bg-black/60 backdrop-blur-md">
          <p className="rounded-2xl bg-white/10 px-6 py-3 text-base font-semibold text-white">
            Rilascia il file audio per riprodurlo localmente
          </p>
        </div>
      )}

      {/* Stage Principale (Singolo o Split-Screen Vinile + Testo / Cover + Testo) */}
      <div
        className="relative h-full w-full"
        style={
          isSplitVinylLyrics
            ? {
                background: `radial-gradient(circle at 32% 48%, ${palette.primary}55 0%, ${palette.secondary}38 42%, #07080d 92%)`,
              }
            : undefined
        }
      >
        {isSplitVinylLyrics ? (
          <div className="relative grid h-full w-full grid-cols-1 md:grid-cols-2 items-center overflow-hidden">
            {/* Layer Copertina Blurrata sotto Vinile + Testo (#6) */}
            {blurredCoverLayer && activeArtwork && (
              <>
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 scale-125 opacity-45 blur-[90px] saturate-150 transition-all duration-1000"
                  style={{
                    backgroundImage: `url(${activeArtwork})`,
                    backgroundSize: 'cover',
                    backgroundPosition: 'center',
                  }}
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0"
                  style={{
                    background:
                      'radial-gradient(circle at 50% 45%, rgba(8,10,16,0.22) 0%, rgba(6,8,14,0.82) 100%)',
                  }}
                />
              </>
            )}
            <div className="relative z-10 h-full w-full flex items-center justify-center pl-4">
              <VinylDeck2D
                title={activeTitle}
                artist={activeArtist}
                artworkUrl={activeArtwork}
                isPlaying={activeIsPlaying}
                hasTrack={hasTrack}
                palette={palette}
                compact
              />
            </div>
            <div className="relative z-10 h-full w-full flex items-center justify-center pr-4">
              <LyricsViewport
                lines={lyrics}
                status={lyricsStatus}
                hasWordTiming={hasWordTiming}
                positionMs={playback.positionMs}
                offsetMs={offsetMs}
                onChangeOffsetMs={setOffsetMs}
                styleId={styleId}
                onChangeStyleId={setStyleId}
                harmony={harmony}
                onChangeHarmony={setHarmony}
                palette={palette}
                artworkUrl={activeArtwork}
                trackTitle={activeTitle}
                trackArtist={activeArtist}
                settingsOpen={lyricsSettingsOpen}
                transparentBackdrop
                onSeekSecs={handleSeekSecs}
              />
            </div>
          </div>
        ) : isSplitCoverLyrics ? (
          <div className="relative h-full w-full">
            <CoverStage
              title={activeTitle}
              artist={activeArtist}
              album={activeAlbum}
              artworkUrl={activeArtwork}
              isPlaying={activeIsPlaying}
              palette={palette}
            />
            <div className="absolute inset-0 bg-black/55 backdrop-blur-md">
              <LyricsViewport
                lines={lyrics}
                status={lyricsStatus}
                hasWordTiming={hasWordTiming}
                positionMs={playback.positionMs}
                offsetMs={offsetMs}
                onChangeOffsetMs={setOffsetMs}
                styleId={styleId}
                onChangeStyleId={setStyleId}
                harmony={harmony}
                onChangeHarmony={setHarmony}
                palette={palette}
                artworkUrl={activeArtwork}
                trackTitle={activeTitle}
                trackArtist={activeArtist}
                settingsOpen={lyricsSettingsOpen}
                transparentBackdrop
                onSeekSecs={handleSeekSecs}
              />
            </div>
          </div>
        ) : (
          <>
            {showVinyl && (
              <VinylDeck2D
                title={activeTitle}
                artist={activeArtist}
                artworkUrl={activeArtwork}
                isPlaying={activeIsPlaying}
                hasTrack={hasTrack}
                palette={palette}
              />
            )}

            {!showVinyl && showCover && (
              <CoverStage
                title={activeTitle}
                artist={activeArtist}
                album={activeAlbum}
                artworkUrl={activeArtwork}
                isPlaying={activeIsPlaying}
                palette={palette}
              />
            )}

            {!showVinyl && !showCover && showLyrics && (
              <LyricsViewport
                lines={lyrics}
                status={lyricsStatus}
                hasWordTiming={hasWordTiming}
                positionMs={playback.positionMs}
                offsetMs={offsetMs}
                onChangeOffsetMs={setOffsetMs}
                styleId={styleId}
                onChangeStyleId={setStyleId}
                harmony={harmony}
                onChangeHarmony={setHarmony}
                palette={palette}
                artworkUrl={activeArtwork}
                trackTitle={activeTitle}
                trackArtist={activeArtist}
                settingsOpen={lyricsSettingsOpen}
                onSeekSecs={handleSeekSecs}
              />
            )}
          </>
        )}
      </div>

      {/* Unica Pillola Flottante in basso */}
      <div className="pointer-events-none absolute inset-x-0 bottom-7 z-40 flex justify-center px-4">
        <FloatingPlayerPill
          title={activeTitle}
          artist={activeArtist}
          artworkUrl={activeArtwork}
          isPlaying={activeIsPlaying}
          hasTrack={hasTrack}
          progress={playback.progress}
          durationSecs={activeDuration}
          elapsedText={playback.elapsedText}
          remainingText={playback.remainingText}
          showVinyl={showVinyl}
          showCover={showCover}
          showLyrics={showLyrics}
          blurredCoverLayer={blurredCoverLayer}
          onToggleVinyl={handleToggleVinyl}
          onToggleCover={handleToggleCover}
          onToggleLyrics={handleToggleLyrics}
          onToggleBlurredCoverLayer={() => setBlurredCoverLayer((prev) => !prev)}
          onPlayPause={handlePlayPause}
          onPrev={handlePrev}
          onNext={handleNext}
          onSeekSecs={handleSeekSecs}
          lyricsSettingsOpen={lyricsSettingsOpen}
          onToggleLyricsSettings={() => setLyricsSettingsOpen((v) => !v)}
          isLocalAudio={Boolean(localTrack)}
          onClearLocalAudio={handleClearLocalAudio}
        />
      </div>
    </div>
  );
};

export default VinylTurntableStudio;
