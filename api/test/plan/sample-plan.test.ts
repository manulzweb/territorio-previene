import { describe, expect, it } from "vitest";
import { buildPlan } from "../../src/plan/plan.engine.js";
import { checkConsistency } from "../../src/plan/simulation.js";
import type { RiskEdition } from "../../src/plan/types.js";
import { HAZARD, toStored } from "../../src/risk/risk-api.mapper.js";
import { calibrate, rank } from "../../src/risk/risk-engine.js";
import { riskProfile } from "../../src/risk/risk-profile.js";
import { sampleInputs } from "../risk/sample.js";

function sampleEditionPlan() {
    const inputs = sampleInputs();
    const byId = new Map(inputs.map(input => [input.id_inmueble, input]));
    const calibration = calibrate(inputs, "sample");
    const edition: RiskEdition = {
      ingestionId: "sample",
      profile: {
        methodId: riskProfile.id,
        w1: riskProfile.weights.VF,
        w2: riskProfile.weights.VS,
        rRef: calibration.rRef,
        cuts: { medium: riskProfile.thresholds.medio, high: riskProfile.thresholds.alto, critical: riskProfile.thresholds.critico },
      },
      properties: rank(inputs, calibration).map(result => {
        const stored = toStored(result);
        const input = byId.get(stored.propertyId)!;
        return {
          ...stored,
          zoneId: input.id_zona,
          hazardType: HAZARD[input.tipo_amenaza],
          people: input.num_personas,
          childrenUnder5: input.menores_5,
          olderAdults: input.adultos_mayores,
          peopleWithDisability: input.personas_discapacidad,
          households: 0,
          householdsAcceptingNotifications: 0,
          watercourseDistanceM: input.distancia_cauce_m,
          vegetationDistanceM: input.distancia_vegetacion_m,
          slopePct: input.pendiente_terreno_pct,
          previousEvents: input.eventos_previos,
          occupancyType: input.tipo_ocupacion,
          structuralCondition: input.estado_estructural,
        };
      }),
    };
  return { edition, plan: buildPlan(edition) };
}

describe("plan on the rebalanced official sample", () => {
  it("assigns every critical property a physical measure using the persisted scoring scale", () => {
    const { edition, plan: builtPlan } = sampleEditionPlan();
    expect(checkConsistency(edition)).toEqual([]);
    const plan = builtPlan;
    const critical = plan.zones.flatMap(zone => zone.details).filter(property => property.levelBefore === "critical");
    expect(critical.filter(property => property.mainMeasure === "mitigate")).toHaveLength(54);
    expect(critical.filter(property => property.mainMeasure === "relocate")).toHaveLength(35);
    expect(critical).toHaveLength(89);
    expect(plan.zones.every(zone => zone.interventionComparison.criticalProperties === zone.target.criticalBefore)).toBe(true);
    const reduced = critical.filter(property => property.levelDrops);
    expect(plan.summary.target.criticalLowered).toBe(reduced.length);
    expect(plan.summary.target).toMatchObject({ criticalLowered: 89, criticalPeopleLowered: 539 });
  });

  it("splits the critical properties into mitigated and relocated, and the split holds under ±20 % works performance", () => {
    const { plan } = sampleEditionPlan();
    const target = plan.summary.target;
    expect(target.criticalBefore).toBe(89);
    expect(target.criticalMitigated).toBe(54);
    expect(target.criticalRelocated).toBe(35);
    expect(target.criticalMitigated + target.criticalRelocated).toBe(target.criticalBefore);
    for (const zone of plan.zones) {
      expect(zone.target.criticalMitigated + zone.target.criticalRelocated).toBe(zone.target.criticalBefore);
    }
    const [optimistic, base, conservative] = plan.summary.sensitivity;
    expect([optimistic.label, base.label, conservative.label]).toEqual(["optimistic", "base", "conservative"]);
    expect(base.criticalRelocated).toBe(target.criticalRelocated);
    expect(conservative.criticalRelocated).toBeGreaterThanOrEqual(base.criticalRelocated);
    expect(optimistic.criticalRelocated).toBeLessThanOrEqual(base.criticalRelocated);
    for (const scenario of plan.summary.sensitivity) {
      expect(scenario.criticalMitigated + scenario.criticalRelocated).toBe(89);
    }
  });
});
