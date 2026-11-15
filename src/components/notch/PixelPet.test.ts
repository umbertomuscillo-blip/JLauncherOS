import { describe, expect, it } from 'vitest';
import { detectGenreCadence } from './PixelPet';

describe('PixelPet Rhythm & Cadence Engine', () => {
  describe('detectGenreCadence - Explicit Genres', () => {
    it('accurately maps house genre to 128 BPM (~155ms interval)', () => {
      const result = detectGenreCadence('house');
      expect(result.intervalMs).toBe(155);
      expect(result.genreLabel).toContain('House');
    });

    it('accurately maps reggaeton genre to dembow bounce (~220ms interval)', () => {
      const result = detectGenreCadence('reggaeton');
      expect(result.intervalMs).toBe(220);
      expect(result.genreLabel).toContain('Reggaeton');
    });

    it('accurately maps rap genre to chill cadenced bounce (~260ms interval)', () => {
      const result = detectGenreCadence('rap');
      expect(result.intervalMs).toBe(260);
      expect(result.genreLabel).toContain('Rap');
    });

    it('accurately maps chill genre to ambient tempo (~340ms interval)', () => {
      const result = detectGenreCadence('chill');
      expect(result.intervalMs).toBe(340);
      expect(result.genreLabel).toContain('Chillout');
    });
  });

  describe('detectGenreCadence - Automatic Title Heuristics', () => {
    it('detects house beat from electronic/dance track keywords', () => {
      const result = detectGenreCadence('auto', 'Titanium (David Guetta Electro Club Remix)');
      expect(result.intervalMs).toBe(155);
      expect(result.genreLabel).toBe('House Beat');
    });

    it('detects reggaeton rhythm from latin keywords', () => {
      const result = detectGenreCadence('auto', 'Gasolina - Perreo & Reggaeton Mix');
      expect(result.intervalMs).toBe(220);
      expect(result.genreLabel).toBe('Reggaeton Beat');
    });

    it('detects hip hop / rap rhythm from urban keywords', () => {
      const result = detectGenreCadence('auto', 'Midnight Lo-Fi Chill Hip Hop Beat');
      expect(result.intervalMs).toBe(260);
      expect(result.genreLabel).toBe('Rap Flow');
    });

    it('falls back to standard grooving beat for generic titles', () => {
      const result = detectGenreCadence('auto', 'Bohemian Rhapsody');
      expect(result.intervalMs).toBe(195);
      expect(result.genreLabel).toBe('Grooving Beat');
    });
  });
});
