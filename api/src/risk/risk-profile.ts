/** OFICIAL-1 follows the challenge's suggested formula; calibration is provisional, not an official validated methodology. */
export type Threat = 'inundacion' | 'deslizamiento' | 'incendio_forestal';
export type Level = 'bajo' | 'medio' | 'alto' | 'critico';
export const riskProfile = {
  id: 'OFICIAL-1', revision: '1.0.0-draft',
  weights: { VF: 0.6, VS: 0.4 },
  thresholds: { medio: 20, alto: 40, critico: 60 },
  scale: { percentile: 0.99, maxScore: 100, exposurePersons: 15, slopePct: 50, waterDistanceM: 200, vegetationDistanceM: 200, previousEvents: 6 },
  hazard: { baja: 1/3, media: 2/3, alta: 1 },
  material: { 'Bloque/concreto': 0.1, Mixto: 0.5, Madera: 0.75, Bahareque: 0.8, 'Materiales recuperados': 1 },
  condition: { Bueno: 0.1, Regular: 0.5, Malo: 1 },
  occupation: { Formal: 0, Informal: 1 },
  sisben: { A: 1, B: 0.75, C: 0.35, D: 0.1, 'Sin encuesta': 0.5 },
  tenure: { Propia: 0.1, Arriendo: 0.4, 'Familiar/cedida': 0.5, 'Posesión sin título': 1 },
  physicalWeights: { material: 0.25, condition: 0.30, slope: 0.10, distance: 0.15, events: 0.10, occupation: 0.10 },
  socialWeights: { children: 0.25, seniors: 0.25, disability: 0.25, sisben: 0.15, tenure: 0.10 },
  minimumPublicCell: 5,
} as const;
type WidenNumbers<T> = T extends number ? number : T extends object ? { readonly [K in keyof T]: WidenNumbers<T[K]> } : T extends string ? string : T;
export type RiskProfile = WidenNumbers<typeof riskProfile>;
