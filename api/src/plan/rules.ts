import { OCCUPANCY_TYPE, STRUCTURAL_CONDITION } from "./config.js";
import type { Effect, Measure, MeasureAssignment, PlanConfig, PropertyRisk, RiskLevel, RiskProfile } from "./types.js";
import { applyEffects, levelOf, scoreOf } from "./simulation.js";
import { RISK_LEVELS } from "./types.js";

/** Lowercase without accents, to compare source categories ("Informal", "Regular"…). */
export function normalize(text: string | null): string {
  return (text ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toLowerCase();
}

export function isAtLeast(level: RiskLevel, minimum: RiskLevel): boolean {
  return RISK_LEVELS.indexOf(level) >= RISK_LEVELS.indexOf(minimum);
}

/**
 * R1: is the hazard non-mitigable on site? Returns the reason (Spanish, user-facing) or null.
 * Each threshold is checked only against its own hazard's variable (watercourse → flood,
 * slope → landslide, vegetation → wildfire). Past events inform the risk score.
 */
export function nonMitigableReason(p: PropertyRisk, cfg: PlanConfig): string | null {
  const t = cfg.relocationThresholds;
  if (p.hazardType === "flood" && p.watercourseDistanceM !== null && p.watercourseDistanceM <= t.maxWatercourseDistanceM) {
    return `a ${p.watercourseDistanceM} m del cauce (≤ ${t.maxWatercourseDistanceM} m)`;
  }
  if (p.hazardType === "landslide" && p.slopePct !== null && p.slopePct >= t.minSlopePct) {
    return `pendiente ${p.slopePct} % (≥ ${t.minSlopePct} %)`;
  }
  if (p.hazardType === "wildfire" && p.vegetationDistanceM !== null && p.vegetationDistanceM <= t.maxVegetationDistanceM) {
    return `a ${p.vegetationDistanceM} m de la vegetación (≤ ${t.maxVegetationDistanceM} m)`;
  }
  return null;
}

export function highCriticalShare(properties: PropertyRisk[]): number {
  if (properties.length === 0) return 0;
  return properties.filter((p) => isAtLeast(p.level, "high")).length / properties.length;
}

/** Physical works simulated for eligible properties, including the counterfactual comparison. */
export function mitigationEffects(p: PropertyRisk, cfg: PlanConfig): Effect[] {
  const condition = STRUCTURAL_CONDITION[normalize(p.structuralCondition)] ?? "unknown";
  return cfg.improvableConditions.includes(condition) && !p.flags.includes("imputed_data")
    ? ["reduced_hazard", "reduced_physical_vulnerability"]
    : ["reduced_hazard"];
}

/**
 * Assigns measures to the properties of ONE zone (docs/sdd/10, "Reglas del plan"), in order R1→R4.
 * Only returns properties with at least one measure; a low-level property without flags is not in the plan.
 */
export function assignZoneMeasures(properties: PropertyRisk[], cfg: PlanConfig, profile: RiskProfile): MeasureAssignment[] {
  const zoneMitigates = highCriticalShare(properties) >= cfg.mitigateMinShare;
  const assignments: MeasureAssignment[] = [];

  for (const p of properties) {
    const measures: Measure[] = [];
    const rules: string[] = [];
    const effects: Effect[] = [];

    // R1 · Relocate only when site works are ruled out or cannot bring a critical property below the cut.
    const critical = p.level === "critical";
    const canMitigate = critical || (p.level === "high" && zoneMitigates);
    const mitigation = canMitigate ? mitigationEffects(p, cfg) : [];
    const relocate = critical && (nonMitigableReason(p, cfg) !== null
      || levelOf(scoreOf(applyEffects(p.components, mitigation, cfg.factors), profile), profile) === "critical");
    if (relocate) {
      measures.push("relocate");
      rules.push("R1");
      effects.push("zero_exposure");
    }

    // R2 · Mitigate every remaining critical property; high properties use the zone threshold.
    const mitigate = canMitigate && !relocate;
    if (mitigate) {
      measures.push("mitigate");
      rules.push("R2");
      effects.push(...mitigation);
    }

    // R3 · Monitor and control occupation (does not change the score, D-010)
    const newUnvisited = p.flags.includes("new_construction_unvisited");
    const occupancy = OCCUPANCY_TYPE[normalize(p.occupancyType)];
    const informal = occupancy !== undefined && cfg.informalOccupancies.includes(occupancy) && isAtLeast(p.level, "medium");
    const imputedHigh = p.flags.includes("imputed_data") && isAtLeast(p.level, "high");
    if (newUnvisited || informal || imputedHigh) {
      measures.push("monitor_control");
      rules.push("R3");
    }

    // R4 · Communicate (medium or above without a physical measure; does not change the score, D-010)
    if (!relocate && !mitigate && isAtLeast(p.level, "medium")) {
      measures.push("communicate");
      rules.push("R4");
    }

    if (measures.length === 0) continue;
    assignments.push({ propertyId: p.propertyId, mainMeasure: measures[0], measures, rules, effects });
  }
  return assignments;
}
