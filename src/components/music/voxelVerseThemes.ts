import type { DominantPalette } from './useDominantColors';

export type VoxelVerseStyleId =
  | 'ship'
  | 'portal'
  | 'orbit'
  | 'reel'
  | 'elastic'
  | 'fable'
  | 'visual'
  | 'surge'
  | 'echo'
  | 'halo'
  | 'cascade'
  | 'scatter'
  | 'starboy'
  | 'prism'
  | 'matrix';

export type VoxelColorHarmony =
  | 'source_match'
  | 'tonal'
  | 'analogous'
  | 'complementary'
  | 'split'
  | 'triadic'
  | 'signal'
  | 'ocean'
  | 'sunset';

export interface VoxelStyleMeta {
  id: VoxelVerseStyleId;
  label: string;
  family: 'Signature' | 'Kinetic' | 'Spatial' | 'Editorial';
  fontFamily: string;
  uppercase?: boolean;
}

export const VOXEL_STYLES: VoxelStyleMeta[] = [
  {
    id: 'ship',
    label: 'Ship',
    family: 'Signature',
    fontFamily: '"SF Pro Rounded", "SF Pro Display", system-ui, sans-serif',
  },
  {
    id: 'portal',
    label: 'Portal',
    family: 'Editorial',
    fontFamily: '"SF Pro Rounded", "SF Pro Display", sans-serif',
  },
  {
    id: 'orbit',
    label: 'Orbit',
    family: 'Spatial',
    fontFamily: '"SF Pro Display", -apple-system, sans-serif',
  },
  {
    id: 'reel',
    label: 'Reel',
    family: 'Editorial',
    fontFamily: '"SF Pro Display", -apple-system, sans-serif',
  },
  {
    id: 'elastic',
    label: 'Elastic',
    family: 'Kinetic',
    fontFamily: '"SF Pro Rounded", "SF Pro Display", sans-serif',
  },
  {
    id: 'fable',
    label: 'Fable',
    family: 'Editorial',
    fontFamily: '"New York", "Georgia", "Times New Roman", serif',
  },
  {
    id: 'visual',
    label: 'Visual',
    family: 'Signature',
    fontFamily: '"SF Pro Rounded", "SF Pro Display", system-ui, sans-serif',
  },
  {
    id: 'surge',
    label: 'Surge',
    family: 'Kinetic',
    fontFamily: '"SF Pro Display", -apple-system, sans-serif',
  },
  {
    id: 'echo',
    label: 'Echo',
    family: 'Kinetic',
    fontFamily: '"SF Pro Display", -apple-system, sans-serif',
  },
  {
    id: 'halo',
    label: 'Halo',
    family: 'Kinetic',
    fontFamily: '"SF Pro Display", -apple-system, sans-serif',
  },
  {
    id: 'cascade',
    label: 'Cascade',
    family: 'Spatial',
    fontFamily: '"SF Pro Display", -apple-system, sans-serif',
  },
  {
    id: 'scatter',
    label: 'Scatter',
    family: 'Spatial',
    fontFamily: '"SF Pro Display", -apple-system, sans-serif',
  },
  {
    id: 'starboy',
    label: 'Starboy',
    family: 'Signature',
    fontFamily: '"SF Pro Display", -apple-system, sans-serif',
  },
  {
    id: 'prism',
    label: 'Prism RGB',
    family: 'Kinetic',
    fontFamily: '"SF Pro Display", -apple-system, sans-serif',
  },
  {
    id: 'matrix',
    label: 'Matrix 60Hz',
    family: 'Spatial',
    fontFamily: '"SF Pro Display", -apple-system, sans-serif',
  },
];

export const VOXEL_HARMONIES: { id: VoxelColorHarmony; label: string }[] = [
  { id: 'source_match', label: 'Album' },
  { id: 'tonal', label: 'Tonal' },
  { id: 'analogous', label: 'Analog' },
  { id: 'complementary', label: 'Compl' },
  { id: 'split', label: 'Split' },
  { id: 'triadic', label: 'Triadic' },
  { id: 'signal', label: 'Signal' },
  { id: 'ocean', label: 'Ocean' },
  { id: 'sunset', label: 'Sunset' },
];

export interface VoxelThreeRoleColors {
  text: string;
  highlight: string;
  supporting: string;
  inkOnHighlight: string;
}

function hexToHsl(hex: string): { h: number; s: number; l: number } {
  const clean = hex.replace('#', '');
  const num = parseInt(clean.length === 6 ? clean : '0a84ff', 16);
  const r = ((num >> 16) & 255) / 255;
  const g = ((num >> 8) & 255) / 255;
  const b = (num & 255) / 255;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r:
        h = (g - b) / d + (g < b ? 6 : 0);
        break;
      case g:
        h = (b - r) / d + 2;
        break;
      case b:
        h = (r - g) / d + 4;
        break;
    }
    h /= 6;
  }

  return { h: Math.round(h * 360), s: Math.round(s * 100), l: Math.round(l * 100) };
}

function hsl(h: number, s: number, l: number, alpha = 1): string {
  const hue = ((h % 360) + 360) % 360;
  const sat = Math.max(18, Math.min(96, s));
  const lig = Math.max(18, Math.min(92, l));
  return alpha < 1 ? `hsla(${hue}, ${sat}%, ${lig}%, ${alpha})` : `hsl(${hue}, ${sat}%, ${lig}%)`;
}

export function resolveVoxelRoleColors(
  harmony: VoxelColorHarmony,
  palette?: DominantPalette,
): VoxelThreeRoleColors {
  if (harmony === 'signal') {
    return {
      text: '#FFFFFF',
      highlight: '#FF3B30',
      supporting: 'rgba(255, 255, 255, 0.52)',
      inkOnHighlight: '#FFFFFF',
    };
  }
  if (harmony === 'ocean') {
    return {
      text: '#F0F9FF',
      highlight: '#38BDF8',
      supporting: 'rgba(186, 230, 253, 0.52)',
      inkOnHighlight: '#041423',
    };
  }
  if (harmony === 'sunset') {
    return {
      text: '#FFFBEB',
      highlight: '#F59E0B',
      supporting: 'rgba(253, 230, 138, 0.52)',
      inkOnHighlight: '#1A0F02',
    };
  }

  const base = hexToHsl(palette?.primary || '#0a84ff');
  const sec = hexToHsl(palette?.secondary || '#5ac8fa');
  const accentHsl = hexToHsl(palette?.accent || '#5ac8fa');
  const brightText = hsl(base.h, Math.min(base.s, 35), 94);
  // Garantisce sempre contrasto leggibile anche su copertine full-nere o molto scure
  const safeAccent =
    accentHsl.l < 58
      ? accentHsl.s < 16
        ? '#E2E8F0'
        : hsl(accentHsl.h, Math.max(accentHsl.s, 72), 68)
      : palette?.accent || hsl(sec.h, Math.max(sec.s, 70), 66);

  switch (harmony) {
    case 'tonal':
      return {
        text: brightText,
        highlight: hsl(base.h, base.s, Math.max(base.l, 58)),
        supporting: hsl(base.h, Math.max(base.s - 20, 20), 74, 0.58),
        inkOnHighlight: base.l > 58 ? '#0B0E14' : '#FFFFFF',
      };
    case 'analogous':
      return {
        text: brightText,
        highlight: hsl(base.h + 30, Math.max(base.s, 72), 62),
        supporting: hsl(base.h - 28, 55, 76, 0.58),
        inkOnHighlight: '#0B0E14',
      };
    case 'complementary':
      return {
        text: brightText,
        highlight: hsl(base.h + 180, Math.max(base.s, 78), 60),
        supporting: hsl(base.h, 45, 78, 0.55),
        inkOnHighlight: '#0B0E14',
      };
    case 'split':
      return {
        text: brightText,
        highlight: hsl(base.h + 150, Math.max(base.s, 75), 62),
        supporting: hsl(base.h + 210, 62, 76, 0.58),
        inkOnHighlight: '#0B0E14',
      };
    case 'triadic':
      return {
        text: brightText,
        highlight: hsl(base.h + 120, Math.max(base.s, 75), 60),
        supporting: hsl(base.h + 240, 62, 76, 0.58),
        inkOnHighlight: '#0B0E14',
      };
    case 'source_match':
    default:
      return {
        text: '#FFFFFF',
        highlight: safeAccent,
        supporting: 'rgba(255, 255, 255, 0.54)',
        inkOnHighlight: '#0B0E14',
      };
  }
}
