import React from 'react';
import { Archive, X } from 'lucide-react';

interface ParkedFeaturesModalProps {
  open: boolean;
  onClose: () => void;
}

const PARKED_CATEGORIES = [
  {
    title: 'A. Transizioni & Fisica Sperimentale Desktop',
    items: [
      '8 Transizioni 3D cambio pagina (Cubo 3D, Sfoglia Libro, Card Flip 180°, Fisarmonica, Cilindro, Mazzo Carte, Mulino, Parallax Zoom)',
      'Fisica Pendolo & Rubber-Banding (.pendulum-cell, .rubber-stretch)',
      'Canvas Particellare Ambientale 60 FPS (VoxelWall Particles) e barra Approva V2 / V1',
    ],
  },
  {
    title: 'B. Effetti Luce Schermo & Audio 3D Sperimentale',
    items: [
      'Striscia LED Virtuale ai bordi dello schermo Mac (Ambilight, Arcobaleno, Dual Pulse, Respiro, Strobo Bassi)',
      '6 Stanze Acustiche Binaurali (Studio 4K, Living Room, Cinema, Club, Arena, Car Audio) + EQ Cuffie 10-bande',
      'Stage 3D VoxelVerse Lyrics (CASCADE, Starboy, Prism, Matrix, 3D Vinyl Stack)',
    ],
  },
  {
    title: 'C. Temi Non-Apple di Icone, Dock & Cartelle',
    items: [
      'Icone Dark Chrome AMOLED (filtro procedurale + manifest JPG)',
      '6 Temi Dock extra (Obsidian, Sunset, Outline, Pods, Compact, Tahoe)',
      'Cartelle con foto full-bleed / silhouette CSS Finder disegnata a mano',
    ],
  },
  {
    title: 'D. Temi Extra Widget & Menu Radiale',
    items: [
      'Orologi non-Apple (Braun, Mondaine SBB, Tourbillon V2 tratteggiato)',
      'Temi Meteo extra (Pastel, Story, Almanac, Horizon V2, Bold, Panel)',
      'Menu Radiale Circolare a 6 azioni (Launchy Radial Pocket Shelf) + convertitore rapido PDF/TXT/MD',
    ],
  },
];

export const ParkedFeaturesModal: React.FC<ParkedFeaturesModalProps> = ({ open, onClose }) => {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Parcheggio Feature Future"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-6 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="apple-glass-large flex max-h-[80vh] w-full max-w-2xl flex-col gap-4 p-6 text-[var(--ink-primary)] select-none"
      >
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/10">
              <Archive size={16} className="text-[#0a84ff]" />
            </div>
            <div>
              <h2 className="text-[15px] font-semibold tracking-tight">
                Parcheggio Feature Future
              </h2>
              <p className="text-[11px] text-[var(--ink-secondary)]">
                Funzionalità sperimentali non-Apple messe da parte per futura reintegrazione
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Chiudi Parcheggio Feature"
            className="flex h-7 w-7 items-center justify-center rounded-full bg-white/10 hover:bg-white/20 cursor-pointer"
          >
            <X size={14} />
          </button>
        </div>

        <div className="flex flex-col gap-3 overflow-y-auto pr-1">
          {PARKED_CATEGORIES.map((cat) => (
            <div key={cat.title} className="apple-glass-medium p-3.5">
              <h3 className="text-[12.5px] font-semibold text-[#0a84ff] mb-2">{cat.title}</h3>
              <ul className="flex flex-col gap-1.5 text-[12px] text-[var(--ink-secondary)]">
                {cat.items.map((item) => (
                  <li key={item} className="flex items-start gap-2">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-white/40" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
