import { levelOf, scoreOf } from "../../src/plan/simulation.js";
import type { PropertyRisk, RiskComponents, RiskEdition, RiskProfile } from "../../src/plan/types.js";

/** Test profile with R_ref = 1 so that score = 100·R_raw and every number can be checked by hand. */
export const PROFILE: RiskProfile = { methodId: "OFICIAL-1", w1: 0.6, w2: 0.4, rRef: 1, cuts: { medium: 20, high: 40, critical: 60 } };

const c = (hazard: number, physicalVulnerability: number, socialVulnerability: number, exposure: number): RiskComponents =>
  ({ hazard, physicalVulnerability, socialVulnerability, exposure });

/** R_raw 0.684 → score 68.4 (critical). With hazard×0.6 and VF×0.5: 0.2808 → 28.08 (medium). */
export const CRITICAL = c(0.9, 0.8, 0.7, 1);
/** 0.8·(0.42+0.2)=0.496 → 49.6 (high). */
export const HIGH = c(0.8, 0.7, 0.5, 1);
/** 0.5·(0.3+0.2)=0.25 → 25 (medium). */
export const MEDIUM = c(0.5, 0.5, 0.5, 1);
/** 0.2·(0.18+0.12)·0.5=0.03 → 3 (low). */
export const LOW = c(0.2, 0.3, 0.3, 0.5);

export function property(id: string, zoneId: string, components: RiskComponents, extra: Partial<PropertyRisk> = {}): PropertyRisk {
  const score = scoreOf(components, PROFILE);
  return {
    propertyId: id, zoneId, hazardType: "flood", score, level: levelOf(score, PROFILE), components,
    flags: [], people: 4, childrenUnder5: 0, olderAdults: 0, peopleWithDisability: 0, households: 1, householdsAcceptingNotifications: 1,
    watercourseDistanceM: 100, vegetationDistanceM: null, slopePct: null, previousEvents: 0,
    occupancyType: "Formal", structuralCondition: "Bueno", ...extra,
  };
}

export function edition(properties: PropertyRisk[]): RiskEdition {
  return { ingestionId: "ed-1", profile: PROFILE, properties };
}
