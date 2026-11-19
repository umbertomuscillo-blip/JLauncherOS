import React, { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useVisibilityPause } from "@/context/VisibilityPauseContext";
import { useIPCBridge } from "@/context/IPCBridgeContext";
import {
  getMediaStatus,
  mediaPlayPause,
  mediaNextTrack,
  mediaPreviousTrack,
  mediaSeek,
} from "@/services/tauriBridge";
import type { MediaTrackState } from "../../types/ipc_schema";
import {
  Activity,
  Box,
  Disc3,
  Maximize2,
  Mic2,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Sparkles,
  Volume2,
  Waves,
  X,
} from "lucide-react";
import { fetchSyncedLyrics, type KaraokeLayoutMode, type LyricLine } from "./lrclib";
import SyncedLyrics from "./SyncedLyrics";
import { useDominantColors } from "./useDominantColors";
import { VINYL_SKINS, type VinylSkinId } from "./VinylShader";

const VinylStage3D = React.lazy(() => import("./VinylStage3D"));

type VisualizerMode = "vinyl" | "waves" | "ambient_art";
type AcousticRoomPreset = "normal" | "bathroom_club" | "studio" | "vintage_lofi";

const ROOM_PRESETS: Array<{ id: AcousticRoomPreset; label: string }> = [
  { id: "normal", label: "Normale" },
  { id: "bathroom_club", label: "Club dal bagno" },
  { id: "studio", label: "Studio" },
  { id: "vintage_lofi", label: "Vintage Lo-Fi" },
];

export interface VinylTurntableStudioProps {
  onClose?: () => void;
}

export const VinylTurntableStudio: React.FC<VinylTurntableStudioProps> = ({ onClose }) => {
  const { isAnimationPaused } = useVisibilityPause();
  const { call, subscribe, isAuthenticated } = useIPCBridge();

  const [track, setTrack] = useState<MediaTrackState>({
    title: "Midnight City (Vinyl Edition)",
    artist: "M83 & JARVIS Sound Lab",
    album: "Hurry Up, We're Dreaming",
    duration_seconds: 244,
    position_seconds: 68,
    is_playing: true,
    player_app: "Spotify",
    vinyl_rpm: 33,
    volume: 85,
    album_art_url: "https://images.unsplash.com/photo-1614613535308-eb5fbd3d2c17?w=500&auto=format&fit=crop&q=80",
  });

  const [visualizerMode, setVisualizerMode] = useState<VisualizerMode>("vinyl");
  const [rpm, setRpm] = useState<33 | 45>(33);
  const [roomPreset, setRoomPreset] = useState<AcousticRoomPreset>("normal");
  const [pitchPercent, setPitchPercent] = useState<number>(0);
  const [cuePointSec, setCuePointSec] = useState<number | null>(null);
  const [localAudioUrl, setLocalAudioUrl] = useState<string | null>(null);
  const [isDraggingAudio, setIsDraggingAudio] = useState<boolean>(false);

  const vinylRef = useRef<HTMLDivElement>(null);
  const rotationRef = useRef<number>(0);
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const filterNodeRef = useRef<BiquadFilterNode | null>(null);
  const sourceNodeRef = useRef<MediaElementAudioSourceNode | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const fftBufferRef = useRef<Uint8Array<ArrayBuffer> | null>(null);
  const stageHideTimerRef = useRef<number | null>(null);

  const [vinylFinish, setVinylFinish] = useState<"splatter" | "ice_cyan" | "classic">("splatter");
  const [stageRenderer, setStageRenderer] = useState<"3d" | "2d">("3d");
  const [shaderSkin, setShaderSkin] = useState<VinylSkinId>("classic");
  const [karaokeMode, setKaraokeMode] = useState<KaraokeLayoutMode>("off");
  const [lyrics, setLyrics] = useState<LyricLine[]>([]);
  const [lyricsLoading, setLyricsLoading] = useState<boolean>(false);
  const [ledAudioSync, setLedAudioSync] = useState<boolean>(false);
  const [stageModeEnabled, setStageModeEnabled] = useState<boolean>(false);
  const [isHudHidden, setIsHudHidden] = useState<boolean>(false);
  const [bassLevel, setBassLevel] = useState<number>(0);

  const palette = useDominantColors(track.album_art_url);

  // Chiusura con tasto Escape
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose?.();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  // Sincronizzazione con il player di sistema nativo macOS (Spotify / Apple Music)
  useEffect(() => {
    if (isAnimationPaused) return;

    let isMounted = true;
    const syncNativeMedia = async () => {
      try {
        const status = await getMediaStatus();
        if (status && isMounted) {
          setTrack((prev) => ({
            ...prev,
            title: status.title || prev.title,
            artist: status.artist || prev.artist,
            album: status.album || prev.album,
            is_playing: status.state === "playing",
            duration_seconds: status.durationSecs || prev.duration_seconds,
            position_seconds: status.positionSecs || prev.position_seconds,
            album_art_url: status.artworkUrl || prev.album_art_url,
            player_app: status.player === "spotify" ? "Spotify" : "Apple Music",
          }));
        }
      } catch (err) {
        console.warn("[VinylTurntableStudio] Fallback native status:", err);
      }
    };

    void syncNativeMedia();
    const interval = window.setInterval(syncNativeMedia, 2500);

    return () => {
      isMounted = false;
      window.clearInterval(interval);
    };
  }, [isAnimationPaused]);

  // Animazione Rotazione Vinile a 60 FPS con Delta-Time Fisico (useRef per eliminare re-render parassiti)
  useEffect(() => {
    if (isAnimationPaused || !track.is_playing) return;

    let animFrame: number;
    let lastTime = performance.now();
    // 33 RPM = 198 deg/s, 45 RPM = 270 deg/s, modulati dal Pitch Control DJ Deck (±8%)
    const degPerSec = (rpm === 45 ? 270 : 198) * (1 + pitchPercent / 100);

    const animate = (currentTime: number) => {
      const deltaSec = (currentTime - lastTime) / 1000;
      lastTime = currentTime;
      rotationRef.current = (rotationRef.current + degPerSec * deltaSec) % 360;
      if (vinylRef.current) {
        vinylRef.current.style.transform = `rotate(${rotationRef.current}deg)`;
      }
      animFrame = requestAnimationFrame(animate);
    };

    animFrame = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(animFrame);
  }, [track.is_playing, rpm, pitchPercent, isAnimationPaused]);

  // WebAudio Acoustic Room Simulator + AnalyserNode FFT buffer riusato + Cleanup ObjectURL
  useEffect(() => {
    const audioEl = audioElRef.current;
    if (!audioEl || !localAudioUrl) return;

    audioEl.playbackRate = 1 + pitchPercent / 100;
    if (!audioCtxRef.current) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        const source = ctx.createMediaElementSource(audioEl);
        const filter = ctx.createBiquadFilter();
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        source.connect(filter);
        filter.connect(analyser);
        analyser.connect(ctx.destination);
        audioCtxRef.current = ctx;
        sourceNodeRef.current = source;
        filterNodeRef.current = filter;
        analyserRef.current = analyser;
        fftBufferRef.current = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
      }
    }

    const filter = filterNodeRef.current;
    const ctx = audioCtxRef.current;
    if (filter && ctx) {
      const now = ctx.currentTime;
      if (roomPreset === "bathroom_club") {
        filter.type = "lowpass";
        filter.frequency.setTargetAtTime(380, now, 0.04);
        filter.Q.setTargetAtTime(1.4, now, 0.04);
      } else if (roomPreset === "studio") {
        filter.type = "highshelf";
        filter.frequency.setTargetAtTime(5500, now, 0.04);
        filter.gain.setTargetAtTime(3.0, now, 0.04);
      } else if (roomPreset === "vintage_lofi") {
        filter.type = "bandpass";
        filter.frequency.setTargetAtTime(1100, now, 0.04);
        filter.Q.setTargetAtTime(0.75, now, 0.04);
      } else {
        filter.type = "allpass";
        filter.frequency.setTargetAtTime(1000, now, 0.04);
      }
    }
  }, [roomPreset, pitchPercent, localAudioUrl]);

  // Sampling leggero sub-bass per aura/3D (nessuna allocazione nel loop)
  useEffect(() => {
    if (isAnimationPaused || !track.is_playing || visualizerMode !== "vinyl" || stageRenderer !== "3d") {
      setBassLevel(0);
      return;
    }
    const id = window.setInterval(() => {
      const analyser = analyserRef.current;
      const buf = fftBufferRef.current;
      if (analyser && buf) {
        analyser.getByteFrequencyData(buf);
        const avg = ((buf[0] ?? 0) + (buf[1] ?? 0) + (buf[2] ?? 0) + (buf[3] ?? 0)) / (4 * 255);
        setBassLevel(Number(avg.toFixed(2)));
      } else {
        const pulse = 0.22 + 0.14 * Math.abs(Math.sin(performance.now() * 0.004));
        setBassLevel(Number(pulse.toFixed(2)));
      }
    }, 80);
    return () => window.clearInterval(id);
  }, [isAnimationPaused, track.is_playing, visualizerMode, stageRenderer]);

  // Fetch LRCLIB testi sincronizzati quando Karaoke è attivo
  useEffect(() => {
    if (karaokeMode === "off" || karaokeMode === "zen") return;
    const ac = new AbortController();
    setLyricsLoading(true);
    void fetchSyncedLyrics(track.title, track.artist, track.album, track.duration_seconds, ac.signal)
      .then((lines) => {
        if (!ac.signal.aborted) {
          setLyrics(lines);
          setLyricsLoading(false);
        }
      })
      .catch(() => {
        if (!ac.signal.aborted) setLyricsLoading(false);
      });
    return () => ac.abort();
  }, [karaokeMode, track.title, track.artist, track.album, track.duration_seconds]);

  // Sincronia LED Stanza (Bojia BLE) da daemon
  useEffect(() => {
    const offLed = subscribe(
      "event.iot.ledUpdated",
      (p: { audio_sync_active?: boolean }) => {
        if (typeof p.audio_sync_active === "boolean") setLedAudioSync(p.audio_sync_active);
      },
    );
    if (isAuthenticated) {
      void call<{ audio_sync_active?: boolean }>("iot.led.getStatus")
        .then((res) => {
          if (typeof res.result?.audio_sync_active === "boolean") {
            setLedAudioSync(res.result.audio_sync_active);
          }
        })
        .catch(() => {});
    }
    return () => offLed();
  }, [isAuthenticated, call, subscribe]);

  // Auto-hide HUD in Stage Mode dopo 3.5s
  const resetStageTimer = useCallback(() => {
    setIsHudHidden(false);
    if (stageHideTimerRef.current !== null) {
      window.clearTimeout(stageHideTimerRef.current);
      stageHideTimerRef.current = null;
    }
    if (stageModeEnabled) {
      stageHideTimerRef.current = window.setTimeout(() => {
        setIsHudHidden(true);
      }, 3500);
    }
  }, [stageModeEnabled]);

  useEffect(() => {
    resetStageTimer();
    return () => {
      if (stageHideTimerRef.current !== null) {
        window.clearTimeout(stageHideTimerRef.current);
      }
    };
  }, [stageModeEnabled, resetStageTimer]);

  const handleToggleLedAudioSync = async () => {
    const next = !ledAudioSync;
    setLedAudioSync(next);
    if (!isAuthenticated) return;
    const method = next ? "iot.led.startAudioSync" : "iot.led.stopAudioSync";
    try {
      const res = await call<{ audio_sync_active?: boolean }>(method, next ? { mode: "bass_pulse" } : {});
      if (typeof res.result?.audio_sync_active === "boolean") {
        setLedAudioSync(res.result.audio_sync_active);
      }
    } catch (err) {
      console.error(`[VinylTurntableStudio] ${method} fallito:`, err);
    }
  };

  const handleLyricSeek = async (seconds: number) => {
    setTrack((p) => ({ ...p, position_seconds: seconds }));
    if (localAudioUrl && audioElRef.current) {
      audioElRef.current.currentTime = seconds;
    } else {
      await mediaSeek(seconds);
    }
  };

  useEffect(() => {
    return () => {
      if (localAudioUrl) {
        URL.revokeObjectURL(localAudioUrl);
      }
      if (audioCtxRef.current) {
        void audioCtxRef.current.close();
      }
    };
  }, [localAudioUrl]);

  const handleLocalAudioDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingAudio(false);
    const file = e.dataTransfer.files?.[0];
    if (!file || !file.type.startsWith("audio/")) return;

    if (localAudioUrl) {
      URL.revokeObjectURL(localAudioUrl);
    }
    const nextUrl = URL.createObjectURL(file);
    setLocalAudioUrl(nextUrl);
    setCuePointSec(0);
    setTrack((prev) => ({
      ...prev,
      title: file.name.replace(/\.[^.]+$/, ""),
      artist: "Deck Locale (WebAudio M4)",
      is_playing: true,
      position_seconds: 0,
    }));
    window.setTimeout(() => {
      const el = audioElRef.current;
      if (el) {
        el.src = nextUrl;
        void el.play().catch((err) => console.warn("[VinylTurntableStudio] Riproduzione locale:", err));
      }
    }, 30);
  };

  const handleCue = () => {
    if (audioElRef.current && localAudioUrl) {
      if (cuePointSec === null) {
        setCuePointSec(Math.floor(audioElRef.current.currentTime));
      } else {
        audioElRef.current.currentTime = cuePointSec;
        setTrack((p) => ({ ...p, position_seconds: cuePointSec }));
      }
    } else {
      setCuePointSec((prev) => (prev === null ? track.position_seconds : prev));
    }
  };

  // Controlli Playback con Bridge Nativo macOS o Deck Locale WebAudio
  const handleTogglePlay = async () => {
    if (localAudioUrl && audioElRef.current) {
      if (audioElRef.current.paused) {
        await audioElRef.current.play();
        setTrack((prev) => ({ ...prev, is_playing: true }));
      } else {
        audioElRef.current.pause();
        setTrack((prev) => ({ ...prev, is_playing: false }));
      }
      return;
    }
    try {
      await mediaPlayPause();
      setTrack((prev) => ({ ...prev, is_playing: !prev.is_playing }));
    } catch (e) {
      console.error("[VinylTurntableStudio] Errore mediaPlayPause nativo:", e);
    }
  };

  const handleNext = async () => {
    try {
      await mediaNextTrack();
      const updated = await getMediaStatus();
      if (updated) {
        setTrack((prev) => ({
          ...prev,
          title: updated.title || prev.title,
          artist: updated.artist || prev.artist,
          album: updated.album || prev.album,
          duration_seconds: updated.durationSecs || prev.duration_seconds,
          position_seconds: updated.positionSecs || 0,
          is_playing: updated.state === "playing",
          album_art_url: updated.artworkUrl || prev.album_art_url,
        }));
      }
    } catch (e) {
      console.error("[VinylTurntableStudio] Errore mediaNextTrack nativo:", e);
    }
  };

  const handlePrevious = async () => {
    try {
      await mediaPreviousTrack();
      const updated = await getMediaStatus();
      if (updated) {
        setTrack((prev) => ({
          ...prev,
          title: updated.title || prev.title,
          artist: updated.artist || prev.artist,
          album: updated.album || prev.album,
          duration_seconds: updated.durationSecs || prev.duration_seconds,
          position_seconds: updated.positionSecs || 0,
          is_playing: updated.state === "playing",
          album_art_url: updated.artworkUrl || prev.album_art_url,
        }));
      }
    } catch (e) {
      console.error("[VinylTurntableStudio] Errore mediaPreviousTrack nativo:", e);
    }
  };

  // Formattazione Tempo
  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
  };

  return (
    <div
      onMouseMove={resetStageTimer}
      onDragOver={(e) => {
        e.preventDefault();
        setIsDraggingAudio(true);
      }}
      onDragLeave={() => setIsDraggingAudio(false)}
      onDrop={handleLocalAudioDrop}
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "space-between",
        width: "100%",
        maxWidth: "1360px",
        height: "calc(100vh - 120px)",
        padding: "20px 30px",
        boxSizing: "border-box",
        fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Display', sans-serif",
        userSelect: "none",
        position: "relative",
        outline: isDraggingAudio ? "2px dashed #0a84ff" : "none",
        borderRadius: "24px",
      }}
    >
      <audio
        ref={audioElRef}
        onTimeUpdate={(e) => {
          const el = e.currentTarget;
          setTrack((prev) => ({
            ...prev,
            position_seconds: Math.floor(el.currentTime),
            duration_seconds: Math.floor(el.duration) || prev.duration_seconds,
          }));
        }}
        style={{ display: "none" }}
      />
      {/* Top Header Mode Selector */}
      <div
        className={`ios27-card flex flex-wrap items-center justify-between gap-3 w-full px-4 py-2.5 transition-opacity duration-300 ${
          isHudHidden ? "opacity-0 pointer-events-none" : "opacity-100"
        }`}
      >
        <div className="flex items-center gap-2.5">
          <Disc3 size={20} className="text-sky-300" />
          <span className="text-[14px] font-bold text-white tracking-tight">
            Vinyl Turntable Studio
          </span>
        </div>

        {/* Mode, 3D Shader Skin, Karaoke, LED Sync, Stage & Close */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1">
            {[
              { id: "vinyl", label: "Turntable", icon: <Disc3 size={13} /> },
              { id: "waves", label: "Waves", icon: <Waves size={13} /> },
              { id: "ambient_art", label: "Ambient Art", icon: <Sparkles size={13} /> },
            ].map((mode) => (
              <button
                key={mode.id}
                type="button"
                onClick={() => setVisualizerMode(mode.id as VisualizerMode)}
                className={`ios27-pill flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold cursor-pointer ${
                  visualizerMode === mode.id ? "ios27-pill--active" : "text-white/75"
                }`}
              >
                {mode.icon}
                <span>{mode.label}</span>
              </button>
            ))}
          </div>

          {visualizerMode === "vinyl" && (
            <button
              type="button"
              onClick={() => setStageRenderer((prev) => (prev === "3d" ? "2d" : "3d"))}
              className={`ios27-pill flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold cursor-pointer ${
                stageRenderer === "3d" ? "text-sky-300 border-sky-400/40" : "text-white/70"
              }`}
              title="Commuta Engine Grafico 3D GLSL / 2D Nativo"
            >
              <Box size={12} />
              <span>{stageRenderer === "3d" ? "3D GLSL" : "2D Deck"}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              const order: KaraokeLayoutMode[] = ["off", "split", "center", "zen"];
              setKaraokeMode((prev) => order[(order.indexOf(prev) + 1) % order.length] ?? "off");
            }}
            className={`ios27-pill flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold cursor-pointer ${
              karaokeMode !== "off" ? "ios27-pill--active" : "text-white/70"
            }`}
            title="Modalità Karaoke LRCLIB (Off / Split / Center / Zen)"
          >
            <Mic2 size={12} />
            <span>Lyrics: {karaokeMode.toUpperCase()}</span>
          </button>

          <button
            type="button"
            onClick={() => void handleToggleLedAudioSync()}
            aria-pressed={ledAudioSync}
            className={`ios27-pill flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold cursor-pointer ${
              ledAudioSync ? "text-emerald-200 bg-emerald-500/20 border-emerald-400/40" : "text-white/70"
            }`}
            title="Sincronia Bassi 30-140Hz con LED Bojia BLE"
          >
            <Activity size={12} />
            <span>LED Sync</span>
          </button>

          <button
            type="button"
            onClick={() => setStageModeEnabled((prev) => !prev)}
            aria-pressed={stageModeEnabled}
            className={`ios27-pill flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold cursor-pointer ${
              stageModeEnabled ? "ios27-pill--active" : "text-white/70"
            }`}
            title="Stage Mode: nasconde automaticamente l'HUD dopo 3.5s"
          >
            <Maximize2 size={12} />
            <span>Stage</span>
          </button>

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="ios27-pill flex h-7 w-7 items-center justify-center text-white cursor-pointer"
              title="Chiudi Studio (Esc)"
              aria-label="Chiudi Studio"
            >
              <X size={15} />
            </button>
          )}
        </div>
      </div>

      {/* ==================================================================== */}
      {/* 🎵 MAIN STAGE: VINYL DECK / WAVES / AMBIENT COVER                    */}
      {/* ==================================================================== */}
      <div
        style={{
          flex: 1,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          width: "100%",
          position: "relative",
          margin: "20px 0",
        }}
      >
        {/* MODE 1: 3D GLSL STAGE / 2D SLIPCASE DECK + KARAOKE */}
        {visualizerMode === "vinyl" && (
          <div className="flex flex-col items-center justify-center gap-4 w-full max-w-full">
            {/* Full-bleed Ambient Album Art Backdrop */}
            <div
              aria-hidden="true"
              style={{
                position: "fixed",
                inset: 0,
                zIndex: -2,
                backgroundImage: `url("${
                  track.album_art_url ||
                  "https://images.unsplash.com/photo-1614613535308-eb5fbd3d2c17?w=900&auto=format&fit=crop&q=85"
                }")`,
                backgroundSize: "cover",
                backgroundPosition: "center",
                filter: "blur(76px) saturate(160%) brightness(0.36)",
                transform: "scale(1.15)",
                pointerEvents: "none",
              }}
            />

            <div className="flex flex-wrap items-center justify-center gap-6 w-full px-4">
              {stageRenderer === "3d" ? (
                <div className="flex flex-wrap items-center justify-center gap-5">
                  <Suspense
                    fallback={
                      <div className="ios27-card flex h-[350px] w-[380px] items-center justify-center text-xs text-white/60">
                        Inizializzazione Stage 3D WebGL...
                      </div>
                    }
                  >
                    <VinylStage3D
                      albumArtUrl={track.album_art_url}
                      isPlaying={track.is_playing}
                      rpm={rpm}
                      pitchPercent={pitchPercent}
                      skin={shaderSkin}
                      palette={palette}
                      bassLevel={bassLevel}
                      isAnimationPaused={isAnimationPaused}
                    />
                  </Suspense>

                  {/* 4 GLSL Skins + RPM Selectors */}
                  <div
                    className={`flex flex-col gap-2 transition-opacity duration-300 ${
                      isHudHidden ? "opacity-0 pointer-events-none" : "opacity-100"
                    }`}
                  >
                    <div className="flex gap-1.5">
                      {[33, 45].map((speed) => (
                        <button
                          key={speed}
                          type="button"
                          onClick={() => setRpm(speed as 33 | 45)}
                          className={`ios27-pill ios27-tabular px-3 py-1.5 text-[11px] font-bold cursor-pointer ${
                            rpm === speed ? "ios27-pill--active" : "text-white/75"
                          }`}
                        >
                          {speed} RPM
                        </button>
                      ))}
                    </div>
                    {VINYL_SKINS.map((sk) => (
                      <button
                        key={sk.id}
                        type="button"
                        onClick={() => setShaderSkin(sk.id)}
                        className={`ios27-pill px-3 py-1.5 text-[11px] font-semibold cursor-pointer text-left ${
                          shaderSkin === sk.id ? "ios27-pill--active" : "text-white/75"
                        }`}
                      >
                        Shader: {sk.label}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: "16px",
                    position: "relative",
                    padding: "16px 24px",
                    maxWidth: "100%",
                  }}
                >
                  {/* Left: Cardboard Vinyl Slipcase Jacket Sleeve */}
                  <div
                    style={{
                      width: "330px",
                      height: "330px",
                      borderRadius: "10px",
                      overflow: "hidden",
                      boxShadow: "24px 28px 64px rgba(0, 0, 0, 0.85), -4px 0 12px rgba(0, 0, 0, 0.6)",
                      border: "1px solid rgba(255, 255, 255, 0.18)",
                      position: "relative",
                      zIndex: 3,
                      flexShrink: 0,
                    }}
                  >
                    <img
                      src={
                        track.album_art_url ||
                        "https://images.unsplash.com/photo-1614613535308-eb5fbd3d2c17?w=600&auto=format&fit=crop&q=85"
                      }
                      alt={track.album}
                      style={{ width: "100%", height: "100%", objectFit: "cover" }}
                    />
                  </div>

                  {/* Center-Right: Emerging Grooved Splatter Vinyl Disc + Tonearm */}
                  <div
                    style={{
                      position: "relative",
                      width: "340px",
                      height: "340px",
                      marginLeft: "-96px",
                      zIndex: 2,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <div
                      onClick={() =>
                        setVinylFinish((prev) =>
                          prev === "splatter" ? "ice_cyan" : prev === "ice_cyan" ? "classic" : "splatter",
                        )
                      }
                      title="Clicca per cambiare finitura vinile (Splatter / Ice Cyan / Classic)"
                      style={{
                        width: "326px",
                        height: "326px",
                        borderRadius: "50%",
                        cursor: "pointer",
                        background:
                          vinylFinish === "ice_cyan"
                            ? "radial-gradient(circle, rgba(56,189,248,0.85), #0c4a6e)"
                            : "radial-gradient(circle, #18181b 20%, #09090b 80%)",
                        boxShadow: "0 24px 60px rgba(0, 0, 0, 0.9)",
                        border: "2px solid rgba(255,255,255,0.22)",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                      ref={vinylRef}
                    >
                      <div
                        style={{
                          width: "112px",
                          height: "112px",
                          borderRadius: "50%",
                          overflow: "hidden",
                          border: "3px solid rgba(255, 255, 255, 0.85)",
                        }}
                      >
                        <img
                          src={
                            track.album_art_url ||
                            "https://images.unsplash.com/photo-1614613535308-eb5fbd3d2c17?w=300&auto=format&fit=crop&q=80"
                          }
                          alt=""
                          style={{ width: "100%", height: "100%", objectFit: "cover" }}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {karaokeMode === "split" && (
                <SyncedLyrics
                  lyrics={lyrics}
                  positionSecs={track.position_seconds}
                  layoutMode="split"
                  loading={lyricsLoading}
                  onSeek={(sec) => void handleLyricSeek(sec)}
                />
              )}
            </div>

            {karaokeMode === "center" && (
              <SyncedLyrics
                lyrics={lyrics}
                positionSecs={track.position_seconds}
                layoutMode="center"
                loading={lyricsLoading}
                onSeek={(sec) => void handleLyricSeek(sec)}
              />
            )}
          </div>
        )}

        {/* MODE 2: WAVES VISUALIZER (LAUNCHME 2.08 STYLE) */}
        {visualizerMode === "waves" && (
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              width: "100%",
              height: "100%",
              gap: "24px",
            }}
          >
            <div style={{ display: "flex", alignItems: "flex-end", gap: "6px", height: "160px" }}>
              {Array.from({ length: 48 }).map((_, i) => {
                const heightFactor = Math.sin((i / 48) * Math.PI) * (track.is_playing ? 0.7 + (i % 5) * 0.08 : 0.2);
                return (
                  <span
                    key={i}
                    style={{
                      width: "6px",
                      height: `${Math.max(8, Math.round(heightFactor * 140))}px`,
                      borderRadius: "4px",
                      background: "linear-gradient(to top, #bf5af2, #0a84ff)",
                      boxShadow: "0 0 12px rgba(191, 90, 242, 0.4)",
                      transition: "height 0.12s ease",
                    }}
                  />
                );
              })}
            </div>

            <div style={{ textAlign: "center" }}>
              <span style={{ fontSize: "24px", fontWeight: 800, color: "#ffffff" }}>{track.title}</span>
              <p style={{ fontSize: "14px", color: "#a1a1a6", margin: "4px 0 0 0" }}>
                {track.artist} — {track.album}
              </p>
            </div>
          </div>
        )}

        {/* MODE 3: AMBIENT FULL-SCREEN ART */}
        {visualizerMode === "ambient_art" && (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              width: "100%",
              height: "100%",
              position: "relative",
            }}
          >
            {/* Ambient Blurred Aura */}
            <div
              style={{
                position: "absolute",
                width: "480px",
                height: "480px",
                borderRadius: "50%",
                background: "radial-gradient(circle, rgba(191,90,242,0.4) 0%, rgba(10,132,255,0.2) 60%, transparent 100%)",
                filter: "blur(60px)",
                animation: "pulse 4s infinite alternate",
              }}
            />

            <div
              style={{
                width: "360px",
                height: "360px",
                borderRadius: "24px",
                overflow: "hidden",
                boxShadow: "0 25px 70px rgba(0, 0, 0, 0.9), 0 0 40px rgba(191, 90, 242, 0.4)",
                border: "2px solid rgba(255, 255, 255, 0.2)",
                zIndex: 2,
              }}
            >
              <img
                src={track.album_art_url || "https://images.unsplash.com/photo-1614613535308-eb5fbd3d2c17?w=500&auto=format&fit=crop&q=80"}
                alt={track.album}
                style={{ width: "100%", height: "100%", objectFit: "cover" }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Floating Liquid Glass Controls Pill */}
      <div
        className={`ios27-card flex flex-wrap items-center justify-between gap-3 w-full max-w-[880px] transition-opacity duration-300 ${
          isHudHidden ? "opacity-0 pointer-events-none" : "opacity-100"
        }`}
      >
        {/* Track Title and Artist */}
        <div style={{ display: "flex", flexDirection: "column", maxWidth: "220px" }}>
          <span
            style={{
              fontSize: "14px",
              fontWeight: 700,
              color: "#ffffff",
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
            }}
          >
            {track.title}
          </span>
          <span style={{ fontSize: "11px", color: "#a1a1a6" }}>{track.artist}</span>
        </div>

        {/* Center Controls & Timeline */}
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "6px", flex: 1, maxWidth: "380px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "18px" }}>
            <button
              onClick={handlePrevious}
              style={{ background: "none", border: "none", color: "#ffffff", cursor: "pointer" }}
            >
              <SkipBack size={18} />
            </button>

            <button
              onClick={handleTogglePlay}
              className="flex h-10 w-10 items-center justify-center rounded-full bg-[#0a84ff] text-white shadow-lg cursor-pointer hover:brightness-110 active:scale-95 transition-all"
              title={track.is_playing ? "Pausa" : "Play"}
            >
              {track.is_playing ? <Pause size={18} /> : <Play size={18} />}
            </button>

            <button
              onClick={handleNext}
              style={{ background: "none", border: "none", color: "#ffffff", cursor: "pointer" }}
            >
              <SkipForward size={18} />
            </button>
          </div>

          {/* Interactive Timeline Scrubber */}
          <div style={{ width: "100%", display: "flex", alignItems: "center", gap: "8px" }}>
            <span style={{ fontSize: "10px", color: "#8e8e93", fontVariantNumeric: "tabular-nums" }}>
              {formatTime(track.position_seconds)}
            </span>
            <input
              type="range"
              min={0}
              max={track.duration_seconds || 300}
              value={track.position_seconds || 0}
              onChange={async (e) => {
                const newPos = parseInt(e.target.value, 10);
                setTrack((p) => ({ ...p, position_seconds: newPos }));
                if (localAudioUrl && audioElRef.current) {
                  audioElRef.current.currentTime = newPos;
                } else {
                  await mediaSeek(newPos);
                }
              }}
              style={{ flex: 1, accentColor: "#bf5af2", cursor: "pointer" }}
            />
            <span style={{ fontSize: "10px", color: "#8e8e93", fontVariantNumeric: "tabular-nums" }}>
              {formatTime(track.duration_seconds)}
            </span>
          </div>
        </div>

        {/* Acoustic Room Simulator & DJ Deck Bar */}
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            gap: "12px",
            marginBottom: "8px",
            padding: "6px 14px",
            borderRadius: "999px",
            background: "rgba(255, 255, 255, 0.06)",
            border: "1px solid rgba(255, 255, 255, 0.12)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
            {ROOM_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => setRoomPreset(preset.id)}
                className={`ios27-pill px-2.5 py-1 text-[10px] font-semibold cursor-pointer ${
                  roomPreset === preset.id ? "ios27-pill--active" : "text-white/75"
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "10px", color: "#d1d1d6" }}>
            <span className="ios27-tabular">Pitch {pitchPercent > 0 ? `+${pitchPercent}%` : `${pitchPercent}%`}</span>
            <input
              type="range"
              min={-8}
              max={8}
              step={0.5}
              value={pitchPercent}
              onChange={(e) => setPitchPercent(parseFloat(e.target.value))}
              style={{ width: "76px", accentColor: "#0a84ff", cursor: "pointer" }}
              title="DJ Deck Pitch Control (±8%)"
            />
            <button
              type="button"
              onClick={handleCue}
              style={{
                padding: "3px 8px",
                borderRadius: "6px",
                border: "1px solid rgba(255,255,255,0.2)",
                background: cuePointSec !== null ? "rgba(48,209,88,0.25)" : "rgba(255,255,255,0.08)",
                color: "#ffffff",
                fontSize: "10px",
                fontWeight: 700,
                cursor: "pointer",
              }}
              title="Imposta o salta al Cue Point (Trascina file audio locale sul deck)"
            >
              CUE
            </button>
          </div>
        </div>

        {/* Volume & Details */}
        <div style={{ display: "flex", alignItems: "center", gap: "10px", color: "#a1a1a6" }}>
          <Volume2 size={16} />
          <span style={{ fontSize: "11px", fontWeight: 600 }}>{track.volume ?? 85}%</span>
        </div>
      </div>
    </div>
  );
};

export default VinylTurntableStudio;
