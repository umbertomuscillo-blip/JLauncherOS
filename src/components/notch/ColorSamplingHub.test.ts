import { describe, expect, it } from 'vitest';

describe('ColorSamplingHub Format Engine', () => {
  const hexToRgb = (hex: string): string => {
    const clean = hex.replace('#', '');
    const r = parseInt(clean.substring(0, 2), 16) || 0;
    const g = parseInt(clean.substring(2, 4), 16) || 0;
    const b = parseInt(clean.substring(4, 6), 16) || 0;
    return `rgb(${r}, ${g}, ${b})`;
  };

  it('correctly converts standard HEX codes to RGB notation', () => {
    expect(hexToRgb('#0A84FF')).toBe('rgb(10, 132, 255)');
    expect(hexToRgb('#FFFFFF')).toBe('rgb(255, 255, 255)');
    expect(hexToRgb('#000000')).toBe('rgb(0, 0, 0)');
    expect(hexToRgb('#FF9500')).toBe('rgb(255, 149, 0)');
    expect(hexToRgb('#30D158')).toBe('rgb(48, 209, 88)');
  });
});
