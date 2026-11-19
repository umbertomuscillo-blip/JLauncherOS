import React, { useState, useEffect, useRef } from "react";
import { useVisibilityPause } from "@/context/VisibilityPauseContext";
import {
  getMediaStatus,
  mediaPlayPause,
  mediaNextTrack,
  mediaPreviousTrack,
  mediaSeek,
} from "@/services/tauriBridge";
import type { MediaTrackState } from "../../types/ipc_schema";
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Volume2,
  Disc3,
  Waves,
  Sparkles,
  X,
} from "lucide-react";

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
  const [vinylFinish, setVinylFinish] = useState<"splatter" | "ice_cyan" | "classic">("splatter");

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

  // WebAudio Acoustic Room Simulator + Cleanup ObjectURL (zero memory leak)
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
        source.connect(filter);
        filter.connect(ctx.destination);
        audioCtxRef.current = ctx;
        sourceNodeRef.current = source;
        filterNodeRef.current = filter;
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
        outline: isDraggingAudio ? "2px dashed #bf5af2" : "none",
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
        className="apple-liquid-glass"
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          width: "100%",
          padding: "8px 18px",
          borderRadius: "20px",
          transition: "all 0.25s var(--ease-apple-spring)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
          <Disc3 size={20} color="#bf5af2" />
          <span style={{ fontSize: "14px", fontWeight: 700, color: "#ffffff", letterSpacing: "0.5px" }}>
            Vinyl Turntable Studio & Full-Screen Visualizer
          </span>
        </div>

        {/* Mode Switcher Buttons & Close */}
        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
          <div style={{ display: "flex", gap: "6px" }}>
            {[
              { id: "vinyl", label: "Turntable", icon: <Disc3 size={13} /> },
              { id: "waves", label: "Waves", icon: <Waves size={13} /> },
              { id: "ambient_art", label: "Ambient Art", icon: <Sparkles size={13} /> },
            ].map((mode) => (
              <button
                key={mode.id}
                onClick={() => setVisualizerMode(mode.id as VisualizerMode)}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "6px",
                  padding: "6px 14px",
                  borderRadius: "10px",
                  border: "none",
                  background: visualizerMode === mode.id ? "#bf5af2" : "rgba(255, 255, 255, 0.08)",
                  color: visualizerMode === mode.id ? "#ffffff" : "#a1a1a6",
                  fontSize: "11px",
                  fontWeight: 600,
                  cursor: "pointer",
                  transition: "all 0.15s ease",
                }}
              >
                {mode.icon}
                {mode.label}
              </button>
            ))}
          </div>

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                width: "28px",
                height: "28px",
                borderRadius: "50%",
                background: "rgba(255, 255, 255, 0.1)",
                border: "1px solid rgba(255, 255, 255, 0.15)",
                color: "#ffffff",
                cursor: "pointer",
                transition: "all 0.15s ease",
              }}
              title="Chiudi Studio (Esc)"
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
        {/* MODE 1: REALISTIC SLIPCASE JACKET + EMERGING SPLATTER VINYL + TONEARM (IMG_0140.jpg) */}
        {visualizerMode === "vinyl" && (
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

            {/* Left: Cardboard Vinyl Slipcase Jacket Sleeve (IMG_0140.jpg) */}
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
              {/* Cardboard Spine Highlight */}
              <div
                style={{
                  position: "absolute",
                  inset: 0,
                  background:
                    "linear-gradient(90deg, rgba(255,255,255,0.22) 0%, transparent 4%, transparent 96%, rgba(0,0,0,0.45) 100%)",
                  pointerEvents: "none",
                }}
              />
            </div>

            {/* Center-Right: Emerging Grooved Splatter Vinyl Disc + Metallic Tonearm (IMG_0140.jpg) */}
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
              {/* Spinning Grooved Splatter Vinyl Record (LaunchMe Explore Music reference) */}
              <div
                onClick={() =>
                  setVinylFinish((prev) =>
                    prev === "splatter" ? "ice_cyan" : prev === "ice_cyan" ? "classic" : "splatter",
                  )
                }
                title="Clicca per cambiare finitura vinile (Crimson Splatter / Ice Cyan / Classic)"
                style={{
                  width: "326px",
                  height: "326px",
                  borderRadius: "50%",
                  cursor: "pointer",
                  background:
                    vinylFinish === "splatter"
                      ? `
                        repeating-radial-gradient(
                          circle at 50% 50%,
                          rgba(255, 255, 255, 0.045) 0px,
                          transparent 1.5px,
                          rgba(0, 0, 0, 0.35) 3px
                        ),
                        radial-gradient(circle at 24% 26%, rgba(239,68,68,0.85) 0%, transparent 18%),
                        radial-gradient(circle at 76% 32%, rgba(248,113,113,0.75) 0%, transparent 15%),
                        radial-gradient(circle at 68% 76%, rgba(220,38,38,0.8) 0%, transparent 21%),
                        radial-gradient(circle at 30% 72%, rgba(249,115,22,0.7) 0%, transparent 17%),
                        conic-gradient(
                          from 15deg,
                          #0b0a0e 0deg 26deg,
                          rgba(225, 29, 72, 0.72) 26deg 34deg,
                          #090a0e 34deg 82deg,
                          rgba(239, 68, 68, 0.78) 82deg 95deg,
                          #0b0c10 95deg 155deg,
                          rgba(249, 115, 22, 0.65) 155deg 163deg,
                          #090a0e 163deg 218deg,
                          rgba(220, 38, 38, 0.8) 218deg 232deg,
                          #0b0a0e 232deg 296deg,
                          rgba(244, 63, 94, 0.7) 296deg 305deg,
                          #090a0e 305deg 360deg
                        )
                      `
                      : vinylFinish === "ice_cyan"
                      ? `
                        repeating-radial-gradient(
                          circle at 50% 50%,
                          rgba(255, 255, 255, 0.15) 0px,
                          transparent 2px,
                          rgba(14, 165, 233, 0.08) 4px
                        ),
                        repeating-conic-gradient(
                          from 12deg,
                          rgba(56, 189, 248, 0.72) 0deg 6deg,
                          rgba(226, 232, 240, 0.9) 6deg 20deg,
                          rgba(14, 116, 144, 0.65) 20deg 26deg,
                          rgba(241, 245, 249, 0.92) 26deg 44deg
                        )
                      `
                      : `
                        repeating-radial-gradient(
                          circle at 50% 50%,
                          rgba(255, 255, 255, 0.035) 0px,
                          rgba(255, 255, 255, 0.035) 1px,
                          #0b0c10 2px,
                          #07080b 4px
                        ),
                        conic-gradient(
                          from 0deg,
                          #090a0f 0deg,
                          #262833 42deg,
                          #090a0f 90deg,
                          #1f212b 135deg,
                          #090a0f 180deg,
                          #262833 225deg,
                          #090a0f 270deg,
                          #1f212b 315deg,
                          #090a0f 360deg
                        )
                      `,
                  boxShadow: "0 24px 60px rgba(0, 0, 0, 0.9), inset 0 0 18px rgba(255, 255, 255, 0.14)",
                  border: vinylFinish === "ice_cyan" ? "2px solid rgba(255,255,255,0.65)" : "2px solid #24181c",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  willChange: "transform",
                }}
                ref={vinylRef}
              >
                {/* Center Album Art Vinyl Label Sticker */}
                <div
                  style={{
                    width: "112px",
                    height: "112px",
                    borderRadius: "50%",
                    overflow: "hidden",
                    position: "relative",
                    border: "3px solid rgba(255, 255, 255, 0.85)",
                    boxShadow: "0 4px 14px rgba(0, 0, 0, 0.75)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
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
                  <span
                    style={{
                      position: "absolute",
                      width: "12px",
                      height: "12px",
                      borderRadius: "50%",
                      background: "#090a0f",
                      border: "2px solid rgba(255, 255, 255, 0.7)",
                    }}
                  />
                </div>
              </div>

              {/* Precision Metallic Tonearm Assembly (IMG_0140.jpg right side) */}
              <svg
                width="160"
                height="300"
                viewBox="0 0 160 300"
                fill="none"
                style={{
                  position: "absolute",
                  top: "-10px",
                  right: "-64px",
                  pointerEvents: "none",
                  transformOrigin: "115px 44px",
                  transform: track.is_playing ? "rotate(18deg)" : "rotate(0deg)",
                  transition: "transform 0.75s cubic-bezier(0.22, 1, 0.36, 1)",
                  filter: "drop-shadow(0 10px 18px rgba(0,0,0,0.75))",
                }}
              >
                {/* Gimbal Base */}
                <circle cx="115" cy="44" r="24" fill="#1C1D24" stroke="rgba(255,255,255,0.22)" strokeWidth="1.5" />
                <circle cx="115" cy="44" r="14" fill="#8E8E93" />
                {/* Counterweight */}
                <rect x="106" y="10" width="18" height="16" rx="4" fill="#636366" />
                {/* Brushed Aluminum Arm Tube */}
                <path
                  d="M115 44 L102 195 L74 238"
                  stroke="#E5E5EA"
                  strokeWidth="6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                {/* Cartridge Headshell */}
                <g transform="rotate(32 74 238)">
                  <rect x="64" y="228" width="18" height="28" rx="3" fill="#18191F" stroke="#FFFFFF" strokeWidth="1.2" />
                  <rect x="69" y="254" width="8" height="5" rx="1" fill="#FF9500" />
                </g>
              </svg>
            </div>

            {/* Minimal Speed & Vinyl Finish Selector Pills */}
            <div style={{ display: "flex", flexDirection: "column", gap: "8px", marginLeft: "68px" }}>
              {[33, 45].map((speed) => (
                <button
                  key={speed}
                  type="button"
                  onClick={() => setRpm(speed as 33 | 45)}
                  style={{
                    padding: "7px 14px",
                    borderRadius: "999px",
                    border: "1px solid rgba(255,255,255,0.16)",
                    background: rpm === speed ? "rgba(255,255,255,0.22)" : "rgba(255,255,255,0.06)",
                    color: "#ffffff",
                    fontSize: "11px",
                    fontWeight: 700,
                    cursor: "pointer",
                    fontVariantNumeric: "tabular-nums",
                  }}
                >
                  {speed} RPM
                </button>
              ))}
              <button
                type="button"
                onClick={() =>
                  setVinylFinish((prev) =>
                    prev === "splatter" ? "ice_cyan" : prev === "ice_cyan" ? "classic" : "splatter",
                  )
                }
                style={{
                  padding: "7px 14px",
                  borderRadius: "999px",
                  border: "1px solid rgba(255,255,255,0.16)",
                  background: "rgba(255,255,255,0.08)",
                  color: "#ffffff",
                  fontSize: "11px",
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                {vinylFinish === "splatter" ? "Splatter" : vinylFinish === "ice_cyan" ? "Ice Cyan" : "Classic"}
              </button>
            </div>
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

      {/* ==================================================================== */}
      {/* 🎛️ FLOATING LIQUID GLASS CONTROLS PILL                              */}
      {/* ==================================================================== */}
      <div
        className="apple-liquid-glass"
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "12px",
          width: "100%",
          maxWidth: "840px",
          padding: "14px 20px",
          borderRadius: "28px",
          transition: "all 0.28s var(--ease-apple-spring)",
        }}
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
              style={{
                width: "42px",
                height: "42px",
                borderRadius: "50%",
                background: "#bf5af2",
                border: "none",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "#ffffff",
                cursor: "pointer",
                boxShadow: "0 0 16px rgba(191, 90, 242, 0.6)",
              }}
            >
              {track.is_playing ? <Pause size={20} /> : <Play size={20} />}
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
                style={{
                  padding: "4px 10px",
                  borderRadius: "999px",
                  border: "none",
                  background: roomPreset === preset.id ? "#bf5af2" : "rgba(255,255,255,0.08)",
                  color: "#ffffff",
                  fontSize: "10px",
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                {preset.label}
              </button>
            ))}
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "10px", color: "#d1d1d6" }}>
            <span>Pitch {pitchPercent > 0 ? `+${pitchPercent}%` : `${pitchPercent}%`}</span>
            <input
              type="range"
              min={-8}
              max={8}
              step={0.5}
              value={pitchPercent}
              onChange={(e) => setPitchPercent(parseFloat(e.target.value))}
              style={{ width: "76px", accentColor: "#bf5af2", cursor: "pointer" }}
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
