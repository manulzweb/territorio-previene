import type { OccupancyTypeKey, PlanConfig, StructuralConditionKey } from "./types.js";

/**
 * PLAN-1 profile: **provisional** thresholds and factors from docs/sdd/10-intervention-optimizer.md
 * ("to be calibrated on the sample and validated at mentoring 2"). Declared assumptions, not results.
 */
export const PLAN_1_CONFIG: PlanConfig = {
  planId: "PLAN-1",
  relocationThresholds: {
    maxWatercourseDistanceM: 30,
    minSlopePct: 45,
    maxVegetationDistanceM: 15,
    minPreviousEvents: 4,
  },
  mitigateMinShare: 0.15,
  improvableConditions: ["poor", "fair"],
  informalOccupancies: ["informal"],
  factors: { hazard: 0.6, physicalVulnerability: 0.5 },
  sensitivity: 0.2,
};

/** OFICIAL-1 initial profile (docs/sdd/09). Only used while the Risk Engine does not expose its own. */
export const OFICIAL_1_WEIGHTS = { w1: 0.6, w2: 0.4 } as const;
export const OFICIAL_1_CUTS = { medium: 20, high: 40, critical: 60 } as const;

/**
 * Source categorical values (Spanish, kept as-is in the data; NAMING.md §8.5) mapped to internal keys.
 * Keys are normalized: lowercase, no accents.
 */
export const STRUCTURAL_CONDITION: Record<string, StructuralConditionKey> = {
  bueno: "good",
  regular: "fair",
  malo: "poor",
  "sin dato": "unknown",
};
export const OCCUPANCY_TYPE: Record<string, OccupancyTypeKey> = {
  formal: "formal",
  informal: "informal",
};

/** Exact `intervencion` values of costos_referencia.csv used by costing (data values, not code). */
export const COST_KEYS = {
  relocation: "Reubicación de vivienda (VIP/VIS)",
  structuralImprovement: "Mejoramiento estructural de vivienda",
  retainingWall: "Muro de contención en ladera",
  slopeDrainage: "Drenaje y manejo de aguas en ladera",
  floodControlWork: "Obra de control de inundaciones (canalización de cauce)",
  watercourseCleaning: "Limpieza y mantenimiento de cauce",
  firebreak: "Franja cortafuego y limpieza de vegetación",
  technicalVisit: "Visita técnica de evaluación",
} as const;
