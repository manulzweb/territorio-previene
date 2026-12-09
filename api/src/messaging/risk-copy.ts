/**
 * Message copy per risk level. Code identifiers are English; every user-facing string is Spanish.
 * Colors match the web tokens (web/src/theme/tokens.ts) so email, map and dashboard look like one product.
 */
export const RISK_LEVELS = ["low", "medium", "high", "critical"] as const;
export type RiskLevel = (typeof RISK_LEVELS)[number];

export const BRAND = {
  name: "PrevIA",
  primary: "#123B5D",
  text: "#1F2937",
  muted: "#4B5563",
  background: "#F5F7FA",
  border: "#D9DEE5",
} as const;

export interface LevelCopy {
  /** Spanish label shown to people. */
  label: string;
  color: string;
  onColor: string;
  /** Soft background behind the level banner. */
  tint: string;
  /** BullMQ priority: 1 is the highest. Critical properties jump the queue. */
  priority: number;
  subject: string;
  headline: string;
  intro: string;
  actions: readonly string[];
  /** Short SMS phrase (GSM-7 friendly, no accents outside the GSM-7 alphabet). */
  smsAction: string;
}

export const LEVEL_COPY: Record<RiskLevel, LevelCopy> = {
  critical: {
    label: "Crítico",
    color: "#CF1322",
    onColor: "#FFFFFF",
    tint: "#FFF1F0",
    priority: 1,
    subject: "Riesgo crítico en tu zona: prepárate para evacuar",
    headline: "Tu vivienda está en riesgo crítico",
    intro: "La lluvia y las condiciones de tu zona ponen en peligro tu vivienda. Actúa ahora y ten listo un plan de salida.",
    actions: [
      "Ten a mano documentos, medicamentos y un morral de emergencia.",
      "Identifica la ruta de evacuación y el punto de encuentro más cercano.",
      "Si ves grietas nuevas, agua que sube o ruidos en el terreno, sal de inmediato y llama al 123.",
    ],
    smsAction: "Prepara tu salida y llama al 123 si ves peligro",
  },
  high: {
    label: "Alto",
    color: "#D46B08",
    onColor: "#000000",
    tint: "#FFF7E6",
    priority: 2,
    subject: "Riesgo alto en tu zona: revisa tu plan familiar",
    headline: "Tu vivienda está en riesgo alto",
    intro: "Tu zona tiene condiciones que pueden empeorar con la lluvia. Revisa hoy tu plan familiar de emergencia.",
    actions: [
      "Revisa con tu familia la ruta de evacuación y el punto de encuentro.",
      "Despeja canales y desagües cerca de tu vivienda.",
      "Sigue los avisos oficiales y ten cargado el celular.",
    ],
    smsAction: "Revisa hoy tu plan familiar",
  },
  medium: {
    label: "Medio",
    color: "#D4B106",
    onColor: "#000000",
    tint: "#FEFFE6",
    priority: 3,
    subject: "Riesgo medio en tu zona: recomendaciones de prevención",
    headline: "Tu vivienda está en riesgo medio",
    intro: "No hay una emergencia, pero conviene estar preparados para la temporada de lluvias.",
    actions: [
      "Mantén limpios canales, techos y desagües.",
      "Ten un kit básico con linterna, agua y documentos.",
    ],
    smsAction: "Manten limpios canales y desagues",
  },
  low: {
    label: "Bajo",
    color: "#389E0D",
    onColor: "#000000",
    tint: "#F6FFED",
    priority: 4,
    subject: "Información de prevención para tu zona",
    headline: "Tu vivienda está en riesgo bajo",
    intro: "Tu zona tiene un riesgo bajo. Te compartimos recomendaciones para seguir así.",
    actions: ["Conoce el punto de encuentro de tu barrio.", "Reporta cambios en el terreno a la línea 123."],
    smsAction: "Conoce el punto de encuentro de tu barrio",
  },
};
