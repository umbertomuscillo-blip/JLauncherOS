import type { Transition } from 'framer-motion';

/**
 * Preset fisici Apple WWDC "Designing Fluid Interfaces" tarati per ProMotion 120 FPS.
 * - SPRING_SHEET: smorzamento critico (bounce: 0) per modali e pannelli funzionali.
 * - SPRING_NOTCH: leggero momentum controllato per l'espansione del Dynamic Notch.
 * - SPRING_TAP: risposta immediata su pointer-down (nessuna latenza percepita).
 */
export const SPRING_SHEET: Transition = {
  type: 'spring',
  bounce: 0,
  duration: 0.34,
};

export const SPRING_NOTCH: Transition = {
  type: 'spring',
  bounce: 0.16,
  duration: 0.38,
};

export const SPRING_TAP = {
  scale: 0.97,
  transition: { duration: 0.09, ease: 'easeOut' as const },
};

export const SPRING_REDUCED: Transition = {
  duration: 0.01,
};

export function resolveAppleSpring(reducedMotion: boolean, preset: Transition = SPRING_SHEET): Transition {
  return reducedMotion ? SPRING_REDUCED : preset;
}
