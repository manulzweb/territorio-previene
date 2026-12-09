/** Fuente única de color y medidas. Ningún componente define colores propios. */
export const brand = {
  primary: '#123B5D',
  action: '#1677FF',
  background: '#F5F7FA',
  surface: '#FFFFFF',
  text: '#1F2937',
  textSecondary: '#4B5563',
  border: '#D9DEE5',
} as const;

export type RiskLevel = 'bajo' | 'medio' | 'alto' | 'critico';
export const RISK_LEVELS: readonly RiskLevel[] = ['bajo', 'medio', 'alto', 'critico'] as const;

/** Tokens semánticos de dominio: relleno, texto sobre el relleno (contraste AA) y nombre accesible. */
export const risk: Record<
  RiskLevel,
  { label: string; fill: string; onFill: string; rgb: [number, number, number] }
> = {
  bajo: { label: 'Bajo', fill: '#389E0D', onFill: '#000000', rgb: [0x38, 0x9e, 0x0d] },
  medio: { label: 'Medio', fill: '#D4B106', onFill: '#000000', rgb: [0xd4, 0xb1, 0x06] },
  alto: { label: 'Alto', fill: '#D46B08', onFill: '#000000', rgb: [0xd4, 0x6b, 0x08] },
  critico: { label: 'Crítico', fill: '#CF1322', onFill: '#FFFFFF', rgb: [0xcf, 0x13, 0x22] },
};

export const hazard = {
  inundacion: { label: 'Inundación', color: '#0958D9' },
  deslizamiento: { label: 'Deslizamiento', color: '#874D00' },
  incendio_forestal: { label: 'Incendio forestal', color: '#AD4E00' },
} as const;
export type HazardKey = keyof typeof hazard;

/** Capas de contexto del mapa. */
export const mapColors = {
  waterway: '#0958D9',
  rainStation: '#13A8A8',
  historicalEvent: '#595959',
  inspection: '#722ED1',
  newConstruction: '#000000',
  selection: '#1677FF',
} as const;

export const radius = { base: 6, small: 4 } as const;

/** Luminancia relativa y razón de contraste WCAG 2.x. */
export function contrastRatio(a: string, b: string): number {
  const lum = (hex: string) => {
    const n = parseInt(hex.slice(1), 16);
    const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
      const s = v / 255;
      return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * (ch[0] ?? 0) + 0.7152 * (ch[1] ?? 0) + 0.0722 * (ch[2] ?? 0);
  };
  const [l1, l2] = [lum(a), lum(b)].sort((x, y) => y - x) as [number, number];
  return (l1 + 0.05) / (l2 + 0.05);
}
