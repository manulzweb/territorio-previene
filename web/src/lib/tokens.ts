import type { HazardType, RiskLevel } from './api/types';

/** Hex values mirrored from `index.css` for canvas layers (deck.gl / MapLibre), which cannot read CSS vars. */
export const RISK_HEX: Record<RiskLevel, string> = {
  low: '#34d399',
  medium: '#facc15',
  high: '#fb923c',
  critical: '#f43f5e',
};

export const HAZARD_HEX: Record<HazardType, string> = {
  flood: '#60a5fa',
  landslide: '#d6a36a',
  wildfire: '#f97316',
};

export const MAP_HEX = {
  waterway: '#38bdf8',
  rainStation: '#4fd1ea',
  historicalEvent: '#c5d1df',
  newConstruction: '#e6edf5',
  selection: '#ffffff',
  surface: '#0b111b',
} as const;

/** Background of panels (ink-900) and page (ink-950). */
export const SURFACE_HEX = {
  page: '#070b12',
  panel: '#0b111b',
  text: '#e6edf5',
  muted: '#9aabc0',
  subtle: '#6b7f99',
};

export function hexToRgba(hex: string, alpha = 255): [number, number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255, alpha];
}

/** WCAG 2.x contrast ratio between two hex colours. */
export function contrastRatio(a: string, b: string): number {
  const lum = (hex: string) => {
    const [r, g, bl] = hexToRgba(hex).map((v) => {
      const s = v / 255;
      return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    }) as [number, number, number];
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [l1, l2] = [lum(a), lum(b)].sort((x, y) => y - x) as [number, number];
  return (l1 + 0.05) / (l2 + 0.05);
}
