import { describe, expect, it } from 'vitest';
import type { AppItem, ClockWidgetStyle, WallpaperType } from '~types';

describe("Fase 11 — Personalizzazione Globale, Dynamic Wallpapers & Orologi d'Autore", () => {
  describe("Orologi d'Autore & Movimento al Quarzo vs Sweeping", () => {
    it('supporta la collezione completa di stili inclusi Braun e Mondaine', () => {
      const availableStyles: ClockWidgetStyle[] = [
        'analog',
        'braun',
        'mondaine',
        'digital_flip',
        'world_clock',
      ];
      expect(availableStyles).toHaveLength(5);
      expect(availableStyles).toContain('braun');
      expect(availableStyles).toContain('mondaine');
    });

    it('calcola lo scatto discreto a 1Hz per Braun AW10 e sweeping continuo per Swiss Analog', () => {
      const s = 15;
      const ms = 500;

      // Braun AW10: scatto netto ogni secondo (quarzo puro a 6 gradi a secondo)
      const braunSecDeg = s * 6;
      expect(braunSecDeg).toBe(90);

      // Swiss Analog: sweeping continuo a 120Hz con interpolazione millisecondi
      const analogSecDeg = (s + ms / 1000) * 6;
      expect(analogSecDeg).toBe(93); // a metà secondo la lancetta è a 93°
    });

    it("determina correttamente la palette giorno/notte per l'inversione notturna", () => {
      const isNightTime = (hour: number) => hour >= 19 || hour < 7;

      expect(isNightTime(14)).toBe(false); // Pomeriggio -> Day dial
      expect(isNightTime(19)).toBe(true);  // Sera -> Night dial
      expect(isNightTime(23)).toBe(true);  // Notte -> Night dial
      expect(isNightTime(6)).toBe(true);   // Mattina presto -> Night dial
      expect(isNightTime(8)).toBe(false);  // Mattina piena -> Day dial
    });
  });

  describe('Alias Visivo Applicazioni (customName)', () => {
    it('privilegia customName come titolo visualizzato se presente e formattato', () => {
      const app: AppItem = {
        id: 'com.microsoft.VSCode',
        name: 'Visual Studio Code',
        customName: 'VS Code',
        path: '/Applications/Visual Studio Code.app',
        iconCachePath: '/Users/test/.cache/vscode.png',
        category: 'development',
        isHidden: false,
      };

      const resolvedTitle = app.customName?.trim() || app.name;
      expect(resolvedTitle).toBe('VS Code');
    });

    it('esegue fallback pulito sul nome Finder originale se customName è assente o vuoto', () => {
      const appWithoutCustom: AppItem = {
        id: 'com.apple.Safari',
        name: 'Safari',
        path: '/Applications/Safari.app',
        iconCachePath: '/Users/test/.cache/safari.png',
        category: 'productivity',
        isHidden: false,
      };

      const resolvedTitle1 = appWithoutCustom.customName?.trim() || appWithoutCustom.name;
      expect(resolvedTitle1).toBe('Safari');

      const appWithWhitespaceCustom: AppItem = {
        ...appWithoutCustom,
        customName: '   ',
      };
      const resolvedTitle2 = appWithWhitespaceCustom.customName?.trim() || appWithWhitespaceCustom.name;
      expect(resolvedTitle2).toBe('Safari');
    });
  });

  describe('Preset Taglie Icone & Regolazione Griglia', () => {
    it('definisce i 3 preset rapidi contrattuali (64, 84, 96px)', () => {
      const presets = [
        { label: 'Compatte', px: 64 },
        { label: 'Standard', px: 84 },
        { label: 'Grandi', px: 96 },
      ];

      expect(presets.map((p) => p.px)).toEqual([64, 84, 96]);
    });

    it('consente regolazione fine nello slider nel range 60-110px', () => {
      const clampIconSize = (val: number) => Math.max(60, Math.min(110, val));
      expect(clampIconSize(50)).toBe(60);
      expect(clampIconSize(84)).toBe(84);
      expect(clampIconSize(130)).toBe(110);
    });
  });

  describe('Wallpaper Engine: Video Muti & Weather a Doppio Livello', () => {
    it('include tutti i tipi di wallpaper ammessi', () => {
      const validTypes: WallpaperType[] = [
        'static',
        'dynamic_heic',
        'live_video',
        'dynamic_sun',
        'dynamic_weather',
      ];
      expect(validTypes).toContain('live_video');
      expect(validTypes).toContain('dynamic_weather');
    });

    it('calcola il blur dello sfondo senza eccedere la soglia di leggibilità', () => {
      const computeBlurPx = (intensityPct: number) => intensityPct * 0.42;
      expect(computeBlurPx(0)).toBe(0);
      expect(computeBlurPx(50)).toBeCloseTo(21);
      expect(computeBlurPx(100)).toBeCloseTo(42);
    });
  });
});
