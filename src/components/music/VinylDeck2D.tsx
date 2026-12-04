import React, { useMemo } from 'react';
import { Disc3 } from 'lucide-react';
import type { DominantPalette } from './useDominantColors';
import { useNightLabV2Store } from '@/stores/useNightLabV2Store';

export interface VinylDeck2DProps {
  title: string;
  artist: string;
  artworkUrl?: string;
  isPlaying: boolean;
  hasTrack: boolean;
  palette: DominantPalette;
  compact?: boolean;
}

const SPLATTER_RAYS = [
  { angle: 12, len: 46, width: 12 },
  { angle: 34, len: 52, width: 18 },
  { angle: 61, len: 42, width: 9 },
  { angle: 88, len: 54, width: 15 },
  { angle: 118, len: 48, width: 14 },
  { angle: 147, len: 50, width: 19 },
  { angle: 176, len: 44, width: 10 },
  { angle: 205, len: 53, width: 16 },
  { angle: 233, len: 45, width: 11 },
  { angle: 262, len: 51, width: 17 },
  { angle: 294, len: 47, width: 13 },
  { angle: 326, len: 52, width: 15 },
  { angle: 349, len: 40, width: 9 },
];

export const VinylDeck2D: React.FC<VinylDeck2DProps> = ({
  title,
  artist,
  artworkUrl,
  isPlaying,
  hasTrack,
  palette,
  compact = false,
}) => {
  const splatterGradientId = useMemo(
    () => `splatter-grad-${palette.primary.replace(/[^a-zA-Z0-9]/g, '')}`,
    [palette.primary],
  );
  const v2Enabled = useNightLabV2Store((s) => s.enabled);
  const v2Voxel = useNightLabV2Store((s) => s.features.voxelVerseV2);

  return (
    <div
      className="relative flex h-full w-full items-center justify-center overflow-hidden select-none"
      style={
        compact
          ? undefined
          : {
              background: `radial-gradient(circle at 54% 46%, ${palette.primary}55 0%, ${palette.secondary}38 42%, #07080d 92%)`,
            }
      }
    >
      {/* Gruppone Centrale: Custodia a sinistra + Vinile Splatter a destra + Tonearm */}
      <div className="relative flex items-center justify-center">
        {/* Fensy 3D Vinyl Record Stack (V2.0): Copertine impilate dietro la custodia principale */}
        {v2Enabled && v2Voxel && (
          <>
            <div
              aria-hidden="true"
              style={{
                background: `linear-gradient(135deg, ${palette.secondary}44, #0f172a)`,
                transform: 'translate(-18px, -14px) rotate(-6deg) scale(0.94)',
              }}
              className={`pointer-events-none absolute left-0 z-10 aspect-square rounded-xl border border-white/20 opacity-65 shadow-2xl transition-transform duration-500 ${
                compact ? 'w-[clamp(180px,23vw,290px)]' : 'w-[clamp(240px,34vw,410px)]'
              }`}
            />
            <div
              aria-hidden="true"
              style={{
                background: `linear-gradient(135deg, ${palette.primary}55, #111827)`,
                transform: 'translate(-9px, -7px) rotate(-3deg) scale(0.97)',
              }}
              className={`pointer-events-none absolute left-0 z-[15] aspect-square rounded-xl border border-white/25 opacity-80 shadow-2xl transition-transform duration-500 ${
                compact ? 'w-[clamp(180px,23vw,290px)]' : 'w-[clamp(240px,34vw,410px)]'
              }`}
            />
          </>
        )}
        {/* Custodia Album 1:1 (Sinistra, z-20) */}
        <div
          className={`relative z-20 aspect-square overflow-hidden rounded-xl border border-white/15 bg-[#11131a] shadow-[0_32px_70px_-14px_rgba(0,0,0,0.85)] transition-all duration-500 ${
            compact ? 'w-[clamp(180px,23vw,290px)]' : 'w-[clamp(240px,34vw,410px)]'
          }`}
          style={{
            transform: isPlaying ? 'translateX(0px) scale(1)' : 'translateX(6px) scale(0.99)',
          }}
        >
          {artworkUrl ? (
            <img
              src={artworkUrl}
              alt={title}
              draggable={false}
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-gradient-to-br from-white/8 to-white/[0.02] p-6 text-center">
              <Disc3 className="h-14 w-14 text-white/30" />
              <p className="text-sm font-medium text-white/55">
                {hasTrack ? title : 'Nessun brano in riproduzione'}
              </p>
              {!hasTrack && (
                <p className="text-xs text-white/35">
                  Avvia Spotify, Apple Music o trascina un file audio
                </p>
              )}
            </div>
          )}
          {/* Costina / Riflesso bordo cartonato della custodia */}
          <div className="pointer-events-none absolute inset-y-0 left-0 w-3 bg-gradient-to-r from-white/15 via-white/5 to-transparent" />
          <div className="pointer-events-none absolute inset-0 ring-1 ring-inset ring-white/10" />
        </div>

        {/* Disco Vinile Splatter Rotante (Destra, z-10, fuoriesce da dietro la custodia) */}
        <div className="relative z-10 -ml-[20%] flex items-center justify-center">
          <div
            className={`relative aspect-square rounded-full shadow-[0_28px_60px_rgba(0,0,0,0.85)] ${
              compact ? 'w-[clamp(172px,22vw,278px)]' : 'w-[clamp(230px,32.5vw,392px)]'
            }`}
            style={{
              animation: 'spin 3.2s linear infinite',
              animationPlayState: isPlaying ? 'running' : 'paused',
              willChange: 'transform',
            }}
          >
            <svg viewBox="0 0 200 200" className="h-full w-full overflow-visible">
              <defs>
                <radialGradient id={splatterGradientId} cx="50%" cy="50%" r="50%">
                  <stop offset="28%" stopColor={palette.accent} stopOpacity="0.95" />
                  <stop offset="72%" stopColor={palette.primary} stopOpacity="0.88" />
                  <stop offset="100%" stopColor={palette.primary} stopOpacity="0.55" />
                </radialGradient>
              </defs>

              {/* Base vinile nero profondo */}
              <circle cx="100" cy="100" r="99" fill="#0b0c10" stroke="rgba(255,255,255,0.14)" strokeWidth="0.6" />

              {/* Raggi Splatter in palette estratta dall'album */}
              <g opacity="0.88">
                {SPLATTER_RAYS.map((ray, idx) => (
                  <path
                    key={idx}
                    d={`M 100 100 L ${100 + Math.cos(((ray.angle - ray.width / 2) * Math.PI) / 180) * (44 + ray.len)} ${100 + Math.sin(((ray.angle - ray.width / 2) * Math.PI) / 180) * (44 + ray.len)} Q ${100 + Math.cos((ray.angle * Math.PI) / 180) * (50 + ray.len)} ${100 + Math.sin((ray.angle * Math.PI) / 180) * (50 + ray.len)} ${100 + Math.cos(((ray.angle + ray.width / 2) * Math.PI) / 180) * (44 + ray.len)} ${100 + Math.sin(((ray.angle + ray.width / 2) * Math.PI) / 180) * (44 + ray.len)} Z`}
                    fill={`url(#${splatterGradientId})`}
                  />
                ))}
              </g>

              {/* Micro-solchi concentrici realistici */}
              {[42, 50, 58, 66, 74, 82, 90, 95].map((r) => (
                <circle
                  key={r}
                  cx="100"
                  cy="100"
                  r={r}
                  fill="none"
                  stroke="rgba(255,255,255,0.06)"
                  strokeWidth="0.45"
                />
              ))}

              {/* Label centrale circolare */}
              <circle cx="100" cy="100" r="32" fill="#121318" stroke="rgba(255,255,255,0.18)" strokeWidth="0.6" />
              <circle cx="100" cy="100" r="28" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="0.4" />

              {/* Testo etichetta centrale */}
              <text
                x="100"
                y="93"
                textAnchor="middle"
                fill="rgba(255,255,255,0.9)"
                fontSize="5.2"
                fontWeight="700"
                fontFamily="-apple-system, BlinkMacSystemFont, sans-serif"
              >
                {(title || 'JLAUNCHER').slice(0, 22)}
              </text>
              <text
                x="100"
                y="112"
                textAnchor="middle"
                fill="rgba(255,255,255,0.55)"
                fontSize="4.2"
                fontWeight="500"
                fontFamily="-apple-system, BlinkMacSystemFont, sans-serif"
              >
                {(artist || 'VINYL EDITION').slice(0, 22)}
              </text>

              {/* Foro centrale mandrino */}
              <circle cx="100" cy="100" r="3.4" fill="#07080d" stroke="rgba(255,255,255,0.35)" strokeWidth="0.5" />
            </svg>
          </div>

          {/* Riflesso luce anisoptropica fisso sul vinile (non ruota col disco) */}
          <div
            className="pointer-events-none absolute inset-0 rounded-full"
            style={{
              background:
                'conic-gradient(from 35deg at 50% 50%, rgba(255,255,255,0.14) 0deg, transparent 42deg, transparent 175deg, rgba(255,255,255,0.10) 215deg, transparent 255deg, transparent 360deg)',
              mixBlendMode: 'screen',
            }}
          />

          {/* Braccio Tonearm Metallico SVG (perno in alto a destra del vinile) */}
          <div
            className="pointer-events-none absolute -right-[6%] -top-[4%] z-30 h-[86%] w-[36%] origin-[72%_10%]"
            style={{
              transform: isPlaying ? 'rotate(18deg)' : 'rotate(0deg)',
              transition: 'transform 650ms cubic-bezier(0.22, 1, 0.36, 1)',
            }}
          >
            <svg viewBox="0 0 100 240" className="h-full w-full drop-shadow-[0_10px_18px_rgba(0,0,0,0.65)]">
              <defs>
                <linearGradient id="tonearm-metal" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#94a3b8" />
                  <stop offset="45%" stopColor="#f8fafc" />
                  <stop offset="100%" stopColor="#64748b" />
                </linearGradient>
              </defs>
              {/* Base perno circolare */}
              <circle cx="72" cy="24" r="16" fill="#181a20" stroke="rgba(255,255,255,0.22)" strokeWidth="1.5" />
              <circle cx="72" cy="24" r="8" fill="url(#tonearm-metal)" />
              {/* Contrappeso superiore */}
              <rect x="64" y="2" width="16" height="12" rx="3" fill="#272a34" stroke="rgba(255,255,255,0.2)" strokeWidth="0.8" />
              {/* Braccio tubolare */}
              <path
                d="M 72 24 L 68 158 L 54 196"
                fill="none"
                stroke="url(#tonearm-metal)"
                strokeWidth="4.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {/* Testina / Cartridge */}
              <g transform="translate(46, 192) rotate(22)">
                <rect x="0" y="0" width="14" height="24" rx="2.5" fill="#181a20" stroke="rgba(255,255,255,0.28)" strokeWidth="1" />
                <rect x="4" y="18" width="6" height="4" rx="1" fill="#e2e8f0" />
              </g>
            </svg>
          </div>
        </div>
      </div>
    </div>
  );
};
