import type { HazardType, Provenance, RiskLevel } from '@/lib/api/types';

/**
 * "Arroyo" brand: deep marine ink, Caribbean sand paper, an arroyo-turquoise
 * signal and a guayacan-gold spark. Warm hues are reserved for risk, so brand
 * chrome never competes with the data. Rules live in docs/design/BRAND.md.
 */
export const brandPalette = {
  ink: '#0b2e3a',
  inkRaised: '#123f4e',
  inkLine: '#245160',
  sand: '#f5efe3',
  paper: '#fffdf8',
  arroyo: '#0a6b68',
  arroyoGlow: '#2cd1c0',
  gold: '#f4b63d',
  onInkMuted: '#a9bdc0',
} as const;

export const civic = {
  brand: brandPalette.ink,
  secondary: '#0e7c86',
  action: brandPalette.arroyo,
  background: '#f3f7f6',
  surface: '#ffffff',
  text: '#1b2a2e',
  muted: '#55615f',
  border: '#d9e5e3',
  controlBorder: '#758b88',
  focus: '#0a6b68',
  feedback: { success: '#2b6e46', warning: '#7a5200', error: '#8e1b3a', info: '#245f85' },
  font: "'Figtree Variable', Figtree, system-ui, sans-serif",
  fontDisplay: "'Bricolage Grotesque Variable', 'Figtree Variable', system-ui, sans-serif",
  radius: { small: 8, medium: 14, large: 22 },
  spacing: [4, 8, 12, 16, 24, 32, 40, 48],
  // Motion follows Apple's fluid-interface guidance (via Emil Kowalski's skills):
  // strong ease-out for anything entering or responding to a press, a strong
  // ease-in-out for elements moving on screen, and the iOS sheet curve for drawers.
  motion: {
    press: '140ms',
    fast: '120ms',
    normal: '180ms',
    overlay: '240ms',
    drawer: '320ms',
    easing: 'cubic-bezier(0.23, 1, 0.32, 1)',
    easingInOut: 'cubic-bezier(0.77, 0, 0.175, 1)',
    easingDrawer: 'cubic-bezier(0.32, 0.72, 0, 1)',
  },
} as const;

// These fills also appear on the map and in charts. Medium and high use
// slightly deeper tones than the proposal to reach 3:1 against white.
export const riskColors = {
  low: '#3a7ca5',
  medium: '#b88700',
  high: '#d4551f',
  critical: '#8e1b3a',
} satisfies Record<RiskLevel, string>;

export const riskText = {
  low: '#245f85',
  medium: '#6b4e00',
  high: '#99390f',
  critical: '#8e1b3a',
} satisfies Record<RiskLevel, string>;

export const threatColors = {
  flood: '#0e7c86',
  landslide: '#7a5a3a',
  wildfire: '#b0347a',
} satisfies Record<HazardType, string>;

export const mapColors = {
  waterway: '#2a7f9a',
  rainStation: '#0e7c86',
  historicalEvent: '#6b6455',
  newConstruction: '#4d5f63',
  selection: brandPalette.ink,
  surface: civic.surface,
} as const;

export const provenanceColors = {
  synthetic_challenge: '#55615f',
  open_external: '#245f85',
  calculated: '#0a6b68',
  projected_scenario: '#6a3f8f',
  notification_simulation: '#7a5200',
} satisfies Record<Provenance, string>;

const cssTokens: Record<string, string> = {
  brand: civic.brand,
  secondary: civic.secondary,
  action: civic.action,
  bg: civic.background,
  surface: civic.surface,
  text: civic.text,
  muted: civic.muted,
  border: civic.border,
  'control-border': civic.controlBorder,
  focus: civic.focus,
  projected: provenanceColors.projected_scenario,
  historical: mapColors.historicalEvent,
  imputed: provenanceColors.notification_simulation,
  external: provenanceColors.open_external,
  simulation: provenanceColors.notification_simulation,
  alert: civic.feedback.error,
  selected: mapColors.selection,
  font: civic.font,
  'font-display': civic.fontDisplay,
  ink: brandPalette.ink,
  'ink-raised': brandPalette.inkRaised,
  'ink-line': brandPalette.inkLine,
  sand: brandPalette.sand,
  paper: brandPalette.paper,
  arroyo: brandPalette.arroyo,
  'arroyo-glow': brandPalette.arroyoGlow,
  gold: brandPalette.gold,
  'on-ink-muted': brandPalette.onInkMuted,
  ...Object.fromEntries(Object.entries(civic.feedback).map(([tone, color]) => [`feedback-${tone}`, color])),
  ...Object.fromEntries(Object.entries(riskColors).map(([level, color]) => [`risk-${level}`, color])),
  ...Object.fromEntries(Object.entries(riskText).map(([level, color]) => [`risk-${level}-text`, color])),
  ...Object.fromEntries(Object.entries(threatColors).map(([kind, color]) => [`threat-${kind}`, color])),
  ...Object.fromEntries(civic.spacing.map((space) => [`space-${space}`, `${space / 16}rem`])),
  'radius-sm': `${civic.radius.small}px`,
  'radius-md': `${civic.radius.medium}px`,
  'radius-pill': '999px',
  'radius-lg': `${civic.radius.large}px`,
  'motion-fast': civic.motion.fast,
  'motion-normal': civic.motion.normal,
  'motion-overlay': civic.motion.overlay,
  'motion-press': civic.motion.press,
  'motion-drawer': civic.motion.drawer,
  'motion-easing': civic.motion.easing,
  'motion-easing-in-out': civic.motion.easingInOut,
  'motion-easing-drawer': civic.motion.easingDrawer,
};

export const civicCss = `:root {${Object.entries(cssTokens)
  .map(([name, value]) => `--civic-${name}:${value};`)
  .join('')}}`;
