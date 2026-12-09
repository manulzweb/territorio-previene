import type {
  Effect, MeasureAssignment, PropertyRisk, PropertySimulation, RiskComponents, RiskEdition, RiskFactors, RiskLevel, RiskProfile,
} from "./types.js";
import { RISK_LEVELS } from "./types.js";

/** Same formula as OFICIAL-1 (docs/sdd/09): Score = min(100, 100·A·(w1·VF+w2·VS)·E / R_ref). */
export function scoreOf(c: RiskComponents, p: RiskProfile): number {
  const raw = c.hazard * (p.w1 * c.physicalVulnerability + p.w2 * c.socialVulnerability) * c.exposure;
  return Math.min(100, (100 * raw) / p.rRef);
}

export function levelOf(score: number, p: RiskProfile): RiskLevel {
  if (score >= p.cuts.critical) return "critical";
  if (score >= p.cuts.high) return "high";
  if (score >= p.cuts.medium) return "medium";
  return "low";
}

/** Applies measure effects to the components (D-010: monitor and communicate do not touch them). */
export function applyEffects(c: RiskComponents, effects: Effect[], f: RiskFactors): RiskComponents {
  const r = { ...c };
  if (effects.includes("zero_exposure")) r.exposure = 0;
  if (effects.includes("reduced_hazard")) r.hazard = c.hazard * f.hazard;
  if (effects.includes("reduced_physical_vulnerability")) r.physicalVulnerability = c.physicalVulnerability * f.physicalVulnerability;
  return r;
}

export function simulateProperty(
  p: PropertyRisk,
  assignment: MeasureAssignment | undefined,
  profile: RiskProfile,
  factors: RiskFactors,
): PropertySimulation {
  const effects = assignment?.effects ?? [];
  if (effects.length === 0) {
    // No physical change: keep the Risk Engine's official result, without recomputing.
    return {
      propertyId: p.propertyId, scoreBefore: p.score, levelBefore: p.level,
      scoreAfter: p.score, levelAfter: p.level, levelDrops: false, physicalRiskPersists: false,
    };
  }
  const scoreAfter = scoreOf(applyEffects(p.components, effects, factors), profile);
  const levelAfter = levelOf(scoreAfter, profile);
  return {
    propertyId: p.propertyId,
    scoreBefore: p.score,
    levelBefore: p.level,
    scoreAfter,
    levelAfter,
    levelDrops: RISK_LEVELS.indexOf(levelAfter) < RISK_LEVELS.indexOf(p.level),
    physicalRiskPersists: effects.includes("zero_exposure"),
  };
}

/**
 * Checks that recomputing from the stored components reproduces the Risk Engine's score.
 * Otherwise the profile used by the plan differs from the engine's and the simulation is not reliable.
 */
export function checkConsistency(e: RiskEdition, tolerance = 0.5): string[] {
  const issues: string[] = [];
  for (const p of e.properties) {
    const s = scoreOf(p.components, e.profile);
    if (Math.abs(s - p.score) > tolerance) {
      issues.push(`${p.propertyId}: guardado ${p.score}, recalculado ${s.toFixed(2)}`);
    }
  }
  return issues;
}
