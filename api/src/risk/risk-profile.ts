/** OFICIAL-1 parameters. The published revision is retained for reproducible historical simulations. */
export type Threat = 'inundacion' | 'deslizamiento' | 'incendio_forestal';
export type Level = 'bajo' | 'medio' | 'alto' | 'critico';
export const legacyRiskProfile = {
  id: 'OFICIAL-1', revision: '1.1.0-sdd09',
  /** R_bruto = A × (w1·VF + w2·VS) × E */
  weights: { VF: 0.6, VS: 0.4 },
  thresholds: { medio: 20, alto: 40, critico: 60 },
  scale: {
    /** R_ref = percentil 99 del R_bruto de la edición. */
    percentile: 0.99,
    maxScore: 100,
    /** E = min(1, personas / percentil 95 de personas de la edición). En el sample es 11. */
    exposurePercentile: 0.95,
    occupiedExposureFloor: 0,
  },
  /** A = 0.4·nivel + 0.4·específica + 0.2·historial de la zona. */
  hazardWeights: { nivel: 0.4, especifica: 0.4, historial: 0.2 },
  hazard: { baja: 1 / 3, media: 2 / 3, alta: 1 },
  /** Variable específica por amenaza, recortada a [0,1]. */
  specific: { waterDistanceM: 200, slopePct: 60, vegetationDistanceM: 100 },
  /** VF = 0.30·material + 0.30·estado + 0.15·informal + 0.15·min(1, eventos/4) + 0.10·sin obra. */
  physicalWeights: { material: 0.30, condition: 0.30, occupation: 0.15, events: 0.15, noWorks: 0.10 },
  previousEventsSaturation: 4,
  /** Incendio no tiene obra asociada en el sample: «sin obra» fijo. */
  noWorksFire: 0.5,
  /** D-020: material o estado vacíos ("Sin dato") toman un valor conservador y generan la bandera dato_imputado. */
  material: { 'Bloque/concreto': 0.2, Mixto: 0.5, Bahareque: 0.7, Madera: 0.8, 'Materiales recuperados': 1.0, 'Sin dato': 0.6 },
  condition: { Bueno: 0.1, Regular: 0.5, Malo: 1.0, 'Sin dato': 0.6 },
  occupation: { Formal: 0, Informal: 1 },
  /** VS = 0.5·proporción de población vulnerable + 0.3·SISBÉN + 0.2·tenencia (promedio de los hogares). */
  socialWeights: { vulnerable: 0.5, sisben: 0.3, tenure: 0.2 },
  splitVulnerableContributions: false,
  sisben: { A: 1.0, B: 0.75, C: 0.4, D: 0.1, 'Sin encuesta': 0.6 },
  tenure: { 'Posesión sin título': 1.0, 'Familiar/cedida': 0.6, Arriendo: 0.5, Propia: 0.2 },
  /** Zonas con menos inmuebles que esto no se publican en la vista agregada. */
  minimumPublicCell: 5,
} as const;
type WidenNumbers<T> = T extends number ? number : T extends object ? { readonly [K in keyof T]: WidenNumbers<T[K]> } : T extends string ? string : T extends boolean ? boolean : T;
export type RiskProfile = WidenNumbers<typeof legacyRiskProfile>;


export const vulnerabilityBalancedRiskProfile: RiskProfile = {
  ...legacyRiskProfile,
  revision: '1.2.0-vulnerability-balance',
  weights: { VF: 0.65, VS: 0.35 },
  scale: { ...legacyRiskProfile.scale, occupiedExposureFloor: 0.75 },
  physicalWeights: { material: 0.25, condition: 0.40, occupation: 0.10, events: 0.15, noWorks: 0.10 },
  socialWeights: { vulnerable: 0.65, sisben: 0.25, tenure: 0.10 },
  splitVulnerableContributions: true,
};

// 1.3.0 kept for reproducible historical editions (cuts 20/55/75).
export const calibratedCutsRiskProfile: RiskProfile = {
  ...vulnerabilityBalancedRiskProfile,
  revision: '1.3.0-calibrated-cuts',
  thresholds: { medio: 20, alto: 55, critico: 75 },
};

/**
 * Same score and ranking as 1.3.0; only the cuts change. 25/50/75 follow the classic hazard × structural-condition
 * matrix (docs/sdd/09-risk-engine.md, "Justificación de los cortes"): the median score of "high hazard + poor
 * condition" is 75.4, "high + fair" 58.5, "medium + poor" 50.1. Fixed cuts, never recomputed by quantile.
 */
export const riskProfile: RiskProfile = {
  ...vulnerabilityBalancedRiskProfile,
  revision: '1.4.0-matrix-cuts',
  thresholds: { medio: 25, alto: 50, critico: 75 },
};

export function profileForRevision(revision: string): RiskProfile | undefined {
  return [riskProfile, calibratedCutsRiskProfile, vulnerabilityBalancedRiskProfile, legacyRiskProfile].find(profile => profile.revision === revision);
}
