import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { useLauncherState } from '@/context/LauncherStateContext';
import { useVisibilityPause } from '@/context/VisibilityPauseContext';
import { iconSrc } from '@/services/tauriBridge';
import { retainMediaSubscription, useSystemMediaStore } from '@/stores/useSystemMediaStore';
import { usePreferencesStore } from '@/stores/usePreferencesStore';

export const WallpaperRenderer: React.FC = () => {
  const { theme, activeSpaceId } = useLauncherState();
  const { isAnimationPaused: contextPaused } = useVisibilityPause();
  const [isWindowOccluded, setIsWindowOccluded] = useState<boolean>(false);
  const [spacePresetMap, setSpacePresetMap] = useState<Record<string, string>>(() => {
    try {
      const raw = localStorage.getItem('jlauncheros_space_wallpapers');
      return raw ? (JSON.parse(raw) as Record<string, string>) : {};
    } catch {
      return {};
    }
  });

  useEffect(() => {
    const onBlur = () => setIsWindowOccluded(true);
    const onFocus = () => setIsWindowOccluded(false);
    const onSpaceWallpaper = () => {
      try {
        const raw = localStorage.getItem('jlauncheros_space_wallpapers');
        setSpacePresetMap(raw ? (JSON.parse(raw) as Record<string, string>) : {});
      } catch {
        // ignore
      }
    };
    window.addEventListener('blur', onBlur);
    window.addEventListener('focus', onFocus);
    window.addEventListener('jlauncheros:space-wallpaper', onSpaceWallpaper);
    return () => {
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('jlauncheros:space-wallpaper', onSpaceWallpaper);
    };
  }, []);

  const isAnimationPaused = contextPaused || isWindowOccluded;
  const { wallpaper, glassMode, glassTintColorHex, wallpaperPreset: globalPreset = 'tahoe_cobalt' } = theme;
  const wallpaperPreset = (spacePresetMap[activeSpaceId] as typeof globalPreset | undefined) ?? globalPreset;

  const isSpotifyMode = wallpaper.type === 'spotify_album' || wallpaperPreset === 'spotify_album';
  const mediaInfo = useSystemMediaStore((s) => s.mediaInfo);
  const albumArtworkUrl = isSpotifyMode ? mediaInfo?.artworkUrl : undefined;
  const isMusicPlaying = isSpotifyMode && mediaInfo?.state === 'playing';
  const glowPref = usePreferencesStore((s) => s.prefs['jlauncheros_spotify_glow_speed']);
  const [glowSpeed, setGlowSpeed] = useState<number>(() => {
    const raw = Number(glowPref ?? localStorage.getItem('jlauncheros_spotify_glow_speed') ?? 1.5);
    return Number.isFinite(raw) ? raw : 1.5;
  });

  useEffect(() => {
    const raw = Number(glowPref ?? 1.5);
    if (Number.isFinite(raw)) setGlowSpeed(raw);
  }, [glowPref]);

  useEffect(() => {
    const onGlowChange = () => {
      const raw = Number(localStorage.getItem('jlauncheros_spotify_glow_speed') ?? 1.5);
      setGlowSpeed(Number.isFinite(raw) ? raw : 1.5);
    };
    window.addEventListener('jlauncheros:wallpaper-glow', onGlowChange);
    return () => window.removeEventListener('jlauncheros:wallpaper-glow', onGlowChange);
  }, []);

  useEffect(() => {
    if (!isSpotifyMode || isAnimationPaused) return;
    return retainMediaSubscription();
  }, [isSpotifyMode, isAnimationPaused]);

  const hasLiveSpotifyBg = isSpotifyMode && Boolean(albumArtworkUrl);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const sunCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const weatherCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // 1. Zero-Resource Pause sui Live Video
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (isAnimationPaused) {
      video.pause();
    } else {
      void video.play().catch(() => {});
    }
  }, [isAnimationPaused]);

  // 2. Dynamic Sun Canvas: calcolo procedurale astronomico
  useEffect(() => {
    if (wallpaper.type !== 'dynamic_sun') return;
    const canvas = sunCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
      render();
    };

    const render = () => {
      if (isAnimationPaused) return;

      const now = new Date();
      const hours = now.getHours() + now.getMinutes() / 60;
      const w = canvas.width;
      const h = canvas.height;

      // Angolo del sole: dalle 06:00 alle 18:00 attraversa l'arco
      const isDay = hours >= 6 && hours <= 18;
      const dayProgress = (hours - 6) / 12; // 0 all'alba, 0.5 a mezzogiorno, 1 al tramonto

      const grad = ctx.createLinearGradient(0, 0, 0, h);

      if (isDay) {
        if (dayProgress < 0.25) {
          // Alba
          grad.addColorStop(0, '#1a1c38');
          grad.addColorStop(0.4, '#4a2545');
          grad.addColorStop(0.8, '#c24b42');
          grad.addColorStop(1, '#ff9a56');
        } else if (dayProgress < 0.75) {
          // Giorno pieno
          grad.addColorStop(0, '#0a4275');
          grad.addColorStop(0.5, '#1e6fba');
          grad.addColorStop(1, '#64b5f6');
        } else {
          // Tramonto
          grad.addColorStop(0, '#10132b');
          grad.addColorStop(0.4, '#391c49');
          grad.addColorStop(0.7, '#962b49');
          grad.addColorStop(1, '#f2784b');
        }
      } else {
        // Notte profonda stellata
        grad.addColorStop(0, '#040714');
        grad.addColorStop(0.5, '#0a1128');
        grad.addColorStop(1, '#001f54');
      }

      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Posizione e disco solare o lunare
      if (isDay) {
        const sunX = w * (0.15 + dayProgress * 0.7);
        const sunY = h * 0.85 - Math.sin(dayProgress * Math.PI) * (h * 0.65);

        // Alone solare
        const sunGlow = ctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, 220);
        sunGlow.addColorStop(0, 'rgba(255, 245, 200, 0.95)');
        sunGlow.addColorStop(0.3, 'rgba(255, 210, 120, 0.45)');
        sunGlow.addColorStop(1, 'rgba(255, 180, 80, 0)');

        ctx.fillStyle = sunGlow;
        ctx.beginPath();
        ctx.arc(sunX, sunY, 220, 0, Math.PI * 2);
        ctx.fill();

        // Nucleo sole
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(sunX, sunY, 28, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Luna notturna
        const moonX = w * 0.75;
        const moonY = h * 0.22;
        const moonGlow = ctx.createRadialGradient(moonX, moonY, 5, moonX, moonY, 100);
        moonGlow.addColorStop(0, 'rgba(240, 245, 255, 0.8)');
        moonGlow.addColorStop(0.4, 'rgba(180, 205, 240, 0.25)');
        moonGlow.addColorStop(1, 'rgba(100, 150, 220, 0)');

        ctx.fillStyle = moonGlow;
        ctx.beginPath();
        ctx.arc(moonX, moonY, 100, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#f0f5ff';
        ctx.beginPath();
        ctx.arc(moonX, moonY, 20, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    resize();
    window.addEventListener('resize', resize);
    const intervalId = window.setInterval(render, 60_000);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('resize', resize);
    };
  }, [wallpaper.type, isAnimationPaused]);

  // 3. Dynamic Weather Canvas: Atmosfera a tutto schermo + Gocce gravitazionali su Liquid Glass
  useEffect(() => {
    if (wallpaper.type !== 'dynamic_weather') return;
    const canvas = weatherCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId: number | null = null;

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    // Livello 1: Pioggia atmosferica di fondo (streaks veloci)
    const streakCount = 140;
    const streaks = Array.from({ length: streakCount }, () => ({
      x: Math.random() * window.innerWidth,
      y: Math.random() * window.innerHeight,
      speed: 12 + Math.random() * 16,
      length: 18 + Math.random() * 24,
      opacity: 0.15 + Math.random() * 0.45,
      wind: 1.2 + Math.random() * 1.5,
    }));

    // Livello 2A: Gocce d'acqua statiche condensate sul vetro Liquid Glass
    const staticDropCount = 75;
    const staticDrops = Array.from({ length: staticDropCount }, () => ({
      x: Math.random() * window.innerWidth,
      y: Math.random() * window.innerHeight,
      r: 1.5 + Math.random() * 3.5,
      opacity: 0.35 + Math.random() * 0.45,
    }));

    // Livello 2B: Gocce che colano verso il basso per gravità
    interface FallingDrop {
      x: number;
      y: number;
      r: number;
      vy: number;
      trail: Array<{ y: number; alpha: number; r: number }>;
    }

    const fallingDrops: FallingDrop[] = Array.from({ length: 18 }, () => ({
      x: Math.random() * window.innerWidth,
      y: Math.random() * window.innerHeight,
      r: 2.5 + Math.random() * 3.5,
      vy: 1.2 + Math.random() * 2.8,
      trail: [],
    }));

    // Bagliori atmosferici (fulmini morbidi occasionali)
    let lightningAlpha = 0;

    const render = () => {
      if (isAnimationPaused) return;

      const w = canvas.width;
      const h = canvas.height;

      // Evento fulmine morbido
      if (Math.random() < 0.002 && lightningAlpha <= 0) {
        lightningAlpha = 0.45 + Math.random() * 0.35;
      }

      // Sfondo cielo temporalesco profondo
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, '#090d16');
      grad.addColorStop(0.4, '#111827');
      grad.addColorStop(0.8, '#1e293b');
      grad.addColorStop(1, '#0f172a');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Sovrimpressione bagliore fulmine
      if (lightningAlpha > 0) {
        ctx.fillStyle = `rgba(190, 218, 255, ${lightningAlpha})`;
        ctx.fillRect(0, 0, w, h);
        lightningAlpha *= 0.88;
        if (lightningAlpha < 0.01) lightningAlpha = 0;
      }

      // ──────────────── LIVALLO 1: Pioggia Atmosferica di Fondo ────────────────
      ctx.lineWidth = 1.2;
      for (const s of streaks) {
        ctx.strokeStyle = `rgba(186, 230, 253, ${s.opacity})`;
        ctx.beginPath();
        ctx.moveTo(s.x, s.y);
        ctx.lineTo(s.x - s.wind, s.y + s.length);
        ctx.stroke();

        s.y += s.speed;
        s.x -= s.wind;

        if (s.y > h) {
          s.y = -30;
          s.x = Math.random() * (w + 200);
        }
      }

      // ─────────── LIVELLO 2: Gocce d'Acqua su Vetro Liquid Glass ───────────
      // 2A: Disegno gocce statiche con riflesso speculare a lente
      for (const d of staticDrops) {
        // Ombra inferiore della goccia sul vetro
        ctx.fillStyle = `rgba(0, 0, 0, ${d.opacity * 0.45})`;
        ctx.beginPath();
        ctx.arc(d.x, d.y + 0.8, d.r, 0, Math.PI * 2);
        ctx.fill();

        // Corpo trasparente vitreo
        ctx.fillStyle = `rgba(224, 242, 254, ${d.opacity * 0.75})`;
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
        ctx.fill();

        // Punto di luce speculare superiore (highlight)
        ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
        ctx.beginPath();
        ctx.arc(d.x - d.r * 0.35, d.y - d.r * 0.35, Math.max(0.6, d.r * 0.3), 0, Math.PI * 2);
        ctx.fill();
      }

      // 2B: Disegno e avanzamento gocce che colano verso il basso
      for (const drop of fallingDrops) {
        // Aggiorna scia bagnata (trail)
        drop.trail.push({ y: drop.y, alpha: 0.6, r: drop.r * 0.65 });
        if (drop.trail.length > 25) {
          drop.trail.shift();
        }

        // Disegna scia bagnata con sfumatura
        for (const pt of drop.trail) {
          pt.alpha *= 0.96;
          ctx.fillStyle = `rgba(186, 230, 253, ${pt.alpha * 0.45})`;
          ctx.beginPath();
          ctx.arc(drop.x, pt.y, pt.r, 0, Math.PI * 2);
          ctx.fill();
        }

        // Disegna goccia principale che scivola
        ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
        ctx.beginPath();
        ctx.arc(drop.x, drop.y + 1, drop.r, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = 'rgba(224, 242, 254, 0.85)';
        ctx.beginPath();
        ctx.arc(drop.x, drop.y, drop.r, 0, Math.PI * 2);
        ctx.fill();

        // Riflesso speculare dinamico
        ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
        ctx.beginPath();
        ctx.arc(drop.x - drop.r * 0.3, drop.y - drop.r * 0.3, Math.max(0.8, drop.r * 0.35), 0, Math.PI * 2);
        ctx.fill();

        // Moto gravitazionale vettoriale
        drop.y += drop.vy;

        // Fusione con gocce statiche vicine
        for (const sd of staticDrops) {
          const dist = Math.hypot(drop.x - sd.x, drop.y - sd.y);
          if (dist < drop.r + sd.r) {
            // Ingloba la goccia e accelera
            drop.r = Math.min(6.5, drop.r + 0.15);
            drop.vy = Math.min(5.5, drop.vy + 0.12);
            // Riposiziona la goccia statica
            sd.x = Math.random() * w;
            sd.y = Math.random() * h;
          }
        }

        // Reset goccia se esce dallo schermo
        if (drop.y > h + 20) {
          drop.y = -15;
          drop.x = Math.random() * w;
          drop.r = 2.5 + Math.random() * 3.0;
          drop.vy = 1.2 + Math.random() * 2.5;
          drop.trail = [];
        }
      }

      animId = requestAnimationFrame(render);
    };

    if (!isAnimationPaused) {
      animId = requestAnimationFrame(render);
    }

    return () => {
      if (animId !== null) cancelAnimationFrame(animId);
      window.removeEventListener('resize', resize);
    };
  }, [wallpaper.type, isAnimationPaused]);

  // Sezione Sfondo Statico o Fallback
  const isDynamicHeic = wallpaper.type === 'dynamic_heic';
  const isDayHeic = new Date().getHours() >= 6 && new Date().getHours() <= 18;

  // Stile colore di sfumatura per Liquid Glass Tinted
  const tintOverlay =
    glassMode === 'tinted' && glassTintColorHex ? (
      <div
        style={{
          backgroundColor: glassTintColorHex,
          opacity: 0.18,
          mixBlendMode: 'color',
        }}
        className="absolute inset-0 pointer-events-none"
        aria-hidden="true"
      />
    ) : null;

  return (
    <div className="fixed inset-0 pointer-events-none -z-10 overflow-hidden select-none">
      {/* 1. Sfondo Statico */}
      {wallpaper.type === 'static' && wallpaper.filePath && (
        <img
          src={iconSrc(wallpaper.filePath)}
          alt=""
          className="w-full h-full object-cover animate-in fade-in duration-300"
          onError={(e) => {
            (e.currentTarget as HTMLElement).style.display = 'none';
          }}
        />
      )}

      {/* 1B. Album Spotify / Apple Music: stesso blur e zoom di Vinyl Studio (#10) */}
      {hasLiveSpotifyBg && albumArtworkUrl && (
        <div
          className="relative w-full h-full overflow-hidden transition-colors duration-1000"
          style={{ backgroundColor: '#06080e' }}
        >
          <motion.div
            animate={
              isAnimationPaused || !isMusicPlaying || glowSpeed === 0
                ? { scale: 1.25 }
                : { scale: [1.25, 1.31, 1.25] }
            }
            transition={{
              duration: Math.max(6, 20 / Math.max(glowSpeed, 0.5)),
              repeat: Infinity,
              ease: 'easeInOut',
            }}
            className="pointer-events-none absolute inset-0 opacity-60 blur-[90px] saturate-150 transition-all duration-1000"
            style={{
              backgroundImage: `url(${albumArtworkUrl})`,
              backgroundSize: 'cover',
              backgroundPosition: 'center',
              willChange: 'transform',
            }}
          />
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'radial-gradient(circle at 50% 42%, rgba(8,10,16,0.22) 0%, rgba(6,8,14,0.82) 100%)',
            }}
          />
        </div>
      )}

      {/* 2. Sfondo Statico Caustico Nativo macOS 26 Tahoe (anche fallback quando Spotify è chiuso) */}
      {!hasLiveSpotifyBg && (wallpaper.type === 'static' || isSpotifyMode) && !wallpaper.filePath && (
        <div
          className="relative w-full h-full overflow-hidden transition-colors duration-700 [contain:strict]"
          style={{
            background:
              wallpaperPreset === 'golden_gate'
                ? 'radial-gradient(ellipse 85% 65% at 52% 96%, rgba(253, 186, 116, 0.85) 0%, rgba(251, 146, 60, 0.48) 34%, transparent 72%), radial-gradient(circle at 18% 12%, rgba(147, 197, 253, 0.42) 0%, transparent 56%), linear-gradient(168deg, #3f5878 0%, #647d9b 38%, #c79a7d 74%, #f6bc73 100%)'
                : wallpaperPreset === 'obsidian_silk'
                ? 'radial-gradient(ellipse 64% 64% at 14% 48%, rgba(245, 158, 11, 0.28) 0%, rgba(217, 119, 6, 0.1) 46%, transparent 78%), radial-gradient(ellipse 68% 72% at 86% 68%, rgba(56, 189, 248, 0.28) 0%, rgba(99, 102, 241, 0.18) 44%, transparent 78%), radial-gradient(ellipse at 72% 18%, #1e1b2e 0%, #0a0d16 52%, #05060a 100%)'
                : 'radial-gradient(ellipse 75% 80% at 12% 12%, rgba(56, 189, 248, 0.58) 0%, rgba(37, 99, 235, 0.36) 42%, transparent 76%), radial-gradient(ellipse 65% 75% at 52% 52%, rgba(125, 211, 252, 0.42) 0%, rgba(59, 130, 246, 0.24) 44%, transparent 74%), radial-gradient(ellipse 70% 75% at 88% 88%, rgba(14, 165, 233, 0.5) 0%, rgba(79, 70, 229, 0.32) 45%, transparent 76%), radial-gradient(ellipse at 22% 15%, #1d4ed8 0%, #0c1e4a 38%, #060b19 85%)',
          }}
        />
      )}

      {/* 3. Dynamic HEIC (Giorno / Notte) */}
      {isDynamicHeic && (
        <div
          className="w-full h-full transition-colors duration-1000"
          style={{
            background: isDayHeic
              ? 'radial-gradient(circle at 50% 20%, #38bdf8 0%, #0284c7 40%, #0c4a6e 100%)'
              : 'radial-gradient(circle at 50% 20%, #1e1b4b 0%, #0f172a 50%, #020617 100%)',
          }}
        />
      )}

      {/* 4. Live Video con Zero-Resource Pause & Zero-Audio Mute */}
      {wallpaper.type === 'live_video' && (
        <video
          ref={videoRef}
          src={
            wallpaper.filePath
              ? iconSrc(wallpaper.filePath)
              : 'https://assets.mixkit.co/videos/preview/mixkit-curved-lines-of-light-on-a-dark-background-31475-large.mp4'
          }
          autoPlay
          loop
          muted
          playsInline
          tabIndex={-1}
          disableRemotePlayback
          className="w-full h-full object-cover pointer-events-none select-none"
        />
      )}

      {/* 5. Dynamic Sun Canvas */}
      {wallpaper.type === 'dynamic_sun' && (
        <canvas ref={sunCanvasRef} className="w-full h-full block" />
      )}

      {/* 6. Dynamic Weather Canvas */}
      {wallpaper.type === 'dynamic_weather' && (
        <canvas ref={weatherCanvasRef} className="w-full h-full block" />
      )}

      {/* Tinta di fondo se Liquid Glass Tinted */}
      {tintOverlay}

      {/* Layer Wallpaper Blur regolabile (attivo solo su media esterni/video per zero overdraw GPU) */}
      <div
        style={{
          backdropFilter:
            ((wallpaper.type === 'static' && Boolean(wallpaper.filePath)) ||
              wallpaper.type === 'live_video') &&
            wallpaper.blurIntensity > 0
              ? `blur(${wallpaper.blurIntensity * 0.42}px)`
              : 'none',
          WebkitBackdropFilter:
            ((wallpaper.type === 'static' && Boolean(wallpaper.filePath)) ||
              wallpaper.type === 'live_video') &&
            wallpaper.blurIntensity > 0
              ? `blur(${wallpaper.blurIntensity * 0.42}px)`
              : 'none',
          backgroundColor:
            wallpaper.type === 'dynamic_sun' || wallpaper.type === 'dynamic_weather'
              ? 'rgba(0, 0, 0, 0.06)'
              : `rgba(0, 0, 0, ${Math.min(0.28, 0.04 + (wallpaper.blurIntensity / 100) * 0.22)})`,
        }}
        className="absolute inset-0 transition-[backdrop-filter,background-color] duration-150 pointer-events-none"
        aria-hidden="true"
      />
    </div>
  );
};

export default WallpaperRenderer;
