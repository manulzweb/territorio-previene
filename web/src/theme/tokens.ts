import type { HazardType, Provenance, RiskLevel } from '@/lib/api/types';

export const civic = {
  brand: '#15394b',
  secondary: '#087f8c',
  action: '#245eaa',
  background: '#f4f6f8',
  surface: '#ffffff',
  text: '#172b3a',
  muted: '#526575',
  border: '#cbd5e1',
  controlBorder: '#788d9e',
  focus: '#245eaa',
  feedback: { success: '#216b47', warning: '#82501a', error: '#a32432', info: '#245eaa' },
  font: "'Inter Variable', Inter, system-ui, sans-serif",
  radius: { small: 4, medium: 6, large: 8 },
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
  low: '#28834f',
  medium: '#a67a00',
  high: '#c25813',
  critical: '#c52f36',
} satisfies Record<RiskLevel, string>;

export const riskText = {
  low: '#216a42',
  medium: '#725400',
  high: '#8f400d',
  critical: '#a8242b',
} satisfies Record<RiskLevel, string>;

export const threatColors = {
  flood: '#326bb4',
  landslide: '#855699',
  wildfire: '#a2507d',
} satisfies Record<HazardType, string>;

export const mapColors = {
  waterway: '#26738f',
  rainStation: '#087f8c',
  historicalEvent: '#5c6375',
  newConstruction: '#425a6b',
  selection: '#15394b',
  surface: civic.surface,
} as const;

export const provenanceColors = {
  synthetic_challenge: '#526575',
  open_external: '#235b88',
  calculated: '#086372',
  projected_scenario: '#69419a',
  notification_simulation: '#805117',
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
  ...Object.fromEntries(Object.entries(civic.feedback).map(([tone, color]) => [`feedback-${tone}`, color])),
  ...Object.fromEntries(Object.entries(riskColors).map(([level, color]) => [`risk-${level}`, color])),
  ...Object.fromEntries(Object.entries(riskText).map(([level, color]) => [`risk-${level}-text`, color])),
  ...Object.fromEntries(Object.entries(threatColors).map(([kind, color]) => [`threat-${kind}`, color])),
  ...Object.fromEntries(civic.spacing.map((space) => [`space-${space}`, `${space / 16}rem`])),
  'radius-sm': `${civic.radius.small}px`,
  'radius-md': `${civic.radius.medium}px`,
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
