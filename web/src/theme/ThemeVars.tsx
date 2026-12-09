import { useEffect } from 'react';
import { brand, mapColors, risk } from './tokens';

/** Publica los tokens como CSS variables en :root (única fuente: tokens.ts). */
export function ThemeVars() {
  useEffect(() => {
    const root = document.documentElement.style;
    root.setProperty('--pv-primary', brand.primary);
    root.setProperty('--pv-action', brand.action);
    root.setProperty('--pv-background', brand.background);
    root.setProperty('--pv-surface', brand.surface);
    root.setProperty('--pv-text', brand.text);
    root.setProperty('--pv-text-secondary', brand.textSecondary);
    root.setProperty('--pv-border', brand.border);
    for (const [k, v] of Object.entries(risk)) {
      root.setProperty(`--pv-risk-${k}`, v.fill);
      root.setProperty(`--pv-risk-${k}-on`, v.onFill);
    }
    for (const [k, v] of Object.entries(mapColors)) root.setProperty(`--pv-map-${k}`, v);
  }, []);
  return null;
}
