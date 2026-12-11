import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { PLAN_1_CONFIG } from "../../src/plan/config.js";
import { costZone, parseCostReferences, sumCosts } from "../../src/plan/costs.js";
import { profileFromCalibration } from "../../src/plan/pg-risk.adapter.js";
import { RiskProfileMismatchError, RiskUnavailableError } from "../../src/plan/risk.port.js";
import { buildPlan, priorityIndex } from "../../src/plan/plan.engine.js";
import { assignZoneMeasures } from "../../src/plan/rules.js";
import { applyEffects, checkConsistency, levelOf, scoreOf } from "../../src/plan/simulation.js";
import { CRITICAL, HIGH, LOW, MEDIUM, PROFILE, edition, property } from "./fixtures.js";

const cfg = PLAN_1_CONFIG;

describe("formula and levels (same as OFICIAL-1)", () => {
  it("computes 68.4 by hand for the critical test property", () => {
    expect(scoreOf(CRITICAL, PROFILE)).toBeCloseTo(68.4, 10);
    expect(levelOf(68.4, PROFILE)).toBe("critical");
  });
  it("respects the cuts at the lower bound of each level", () => {
    expect([19.99, 20, 39.99, 40, 59.99, 60].map((s) => levelOf(s, PROFILE))).toEqual(["low", "medium", "medium", "high", "high", "critical"]);
  });
  it("caps the score at 100", () => {
    expect(scoreOf({ hazard: 1, physicalVulnerability: 1, socialVulnerability: 1, exposure: 1 }, { ...PROFILE, rRef: 0.5 })).toBe(100);
  });
  it("mitigation (hazard×0.6, VF×0.5) takes 68.4 to 28.08", () => {
    const c = applyEffects(CRITICAL, ["reduced_hazard", "reduced_physical_vulnerability"], cfg.factors);
    expect(scoreOf(c, PROFILE)).toBeCloseTo(28.08, 10);
  });
  it("relocation sets exposure and score to 0", () => {
    expect(scoreOf(applyEffects(CRITICAL, ["zero_exposure"], cfg.factors), PROFILE)).toBe(0);
  });
  it("checkConsistency detects a stored score that does not match", () => {
    const p = property("P", "Z", CRITICAL);
    expect(checkConsistency(edition([p]))).toEqual([]);
    expect(checkConsistency(edition([{ ...p, score: 50 }]))).toHaveLength(1);
  });
});

describe("profile from the Risk Engine's stored calibration (risk_calibration)", () => {
  const engineSnapshot = { methodId: "OFICIAL-1", revision: "1.1.0-sdd09", w1: 0.6, w2: 0.4, rRef: 0.11, eRef: 11, maxEventosZona: 15, cortes: { medio: 20, alto: 40, critico: 60 } };
  const row = { revision: "1.1.0-sdd09", r_ref: 0.4974842222222219, profile: engineSnapshot };

  it("reads weights and cuts from the snapshot and R_ref from the r_ref column", () => {
    expect(profileFromCalibration(row, "OFICIAL-1", "1.1.0-sdd09")).toEqual({
      methodId: "OFICIAL-1", w1: 0.6, w2: 0.4, rRef: 0.4974842222222219, cuts: { medium: 20, high: 40, critical: 60 },
    });
  });
  it("also accepts English cuts and numeric strings from pg", () => {
    const p = profileFromCalibration({ revision: "r", r_ref: "0.5", profile: { w1: "0.7", w2: 0.3, cuts: { medium: 25, high: 45, critical: 65 } } }, "M", "r");
    expect(p).toMatchObject({ w1: 0.7, w2: 0.3, rRef: 0.5, cuts: { medium: 25, high: 45, critical: 65 } });
  });
  it("rejects another revision (409 upstream) and incomplete snapshots (503 upstream); no fallback values", () => {
    expect(() => profileFromCalibration({ ...row, revision: "1.0.0-draft" }, "OFICIAL-1", "1.1.0-sdd09")).toThrow(RiskProfileMismatchError);
    expect(() => profileFromCalibration({ ...row, profile: { w1: 0.6, w2: 0.4 } }, "OFICIAL-1", "1.1.0-sdd09")).toThrow(RiskUnavailableError);
    expect(() => profileFromCalibration({ ...row, r_ref: 0 }, "OFICIAL-1", "1.1.0-sdd09")).toThrow(RiskUnavailableError);
  });
});

describe("per-property rules (docs/sdd/10)", () => {
  // Zone with 2 of 4 high/critical properties (50 % ≥ 15 %) → mitigates.
  const highZone = (criticalExtra = {}) => [
    property("C1", "Z", CRITICAL, criticalExtra),
    property("H1", "Z", HIGH),
    property("M1", "Z", MEDIUM),
    property("L1", "Z", LOW),
  ];
  const find = (xs: ReturnType<typeof assignZoneMeasures>, id: string) => xs.find((a) => a.propertyId === id);

  it("R2 mitigates critical and high properties in zones ≥ 15 % and communicates medium ones", () => {
    const a = assignZoneMeasures(highZone(), cfg, PROFILE);
    expect(find(a, "C1")?.measures).toEqual(["mitigate"]);
    expect(find(a, "H1")?.measures).toEqual(["mitigate"]);
    expect(find(a, "M1")?.measures).toEqual(["communicate"]);
    expect(find(a, "L1")).toBeUndefined();
  });
  it("mitigates the critical property even below the threshold and keeps monitoring as secondary", () => {
    const z = [property("C1", "Z", CRITICAL, { flags: ["new_construction_unvisited"] }),
      property("H", "Z", HIGH), ...Array.from({ length: 12 }, (_, k) => property(`L${k}`, "Z", LOW))];
    const assignments = assignZoneMeasures(z, cfg, PROFILE);
    expect(find(assignments, "C1")?.measures).toEqual(["mitigate", "monitor_control"]);
    expect(find(assignments, "H")?.measures).toEqual(["communicate"]);
  });
  it("R1 relocates a critical property ≤ 30 m from the watercourse (flood) with zero exposure", () => {
    const a = find(assignZoneMeasures(highZone({ watercourseDistanceM: 30 }), cfg, PROFILE), "C1");
    expect(a?.mainMeasure).toBe("relocate");
    expect(a?.effects).toEqual(["zero_exposure"]);
  });
  it("R1 does not relocate at 31 m, nor a high property next to the watercourse", () => {
    expect(find(assignZoneMeasures(highZone({ watercourseDistanceM: 31 }), cfg, PROFILE), "C1")?.mainMeasure).toBe("mitigate");
    const high = [property("H1", "Z", HIGH, { watercourseDistanceM: 5 })];
    expect(find(assignZoneMeasures(high, cfg, PROFILE), "H1")?.mainMeasure).toBe("mitigate");
  });
  it("R1 uses each hazard's variable: slope ≥ 45 % for landslide, vegetation ≤ 15 m for wildfire", () => {
    const l = assignZoneMeasures([property("L", "Z", CRITICAL, { hazardType: "landslide", slopePct: 45 })], cfg, PROFILE);
    const w = assignZoneMeasures([property("W", "Z", CRITICAL, { hazardType: "wildfire", vegetationDistanceM: 15 })], cfg, PROFILE);
    const notApplicable = assignZoneMeasures([property("N", "Z", CRITICAL, { hazardType: "landslide", watercourseDistanceM: 5, slopePct: 10 })], cfg, PROFILE);
    expect(l[0].mainMeasure).toBe("relocate");
    expect(w[0].mainMeasure).toBe("relocate");
    expect(notApplicable[0].mainMeasure).toBe("mitigate");
  });
  it("does not treat previous events alone as proof that mitigation is infeasible", () => {
    expect(find(assignZoneMeasures(highZone({ previousEvents: 4 }), cfg, PROFILE), "C1")?.mainMeasure).toBe("mitigate");
  });
  it("relocates a critical property when feasible works still leave its score at or above the critical cut", () => {
    const candidate = property("C", "Z", { hazard: 1, physicalVulnerability: 1, socialVulnerability: 1, exposure: 1 });
    expect(assignZoneMeasures([candidate], cfg, PROFILE)[0]).toMatchObject({
      mainMeasure: "relocate", effects: ["zero_exposure"],
    });
    const improvable = { ...candidate, structuralCondition: "Malo" };
    expect(assignZoneMeasures([improvable], cfg, PROFILE)[0].mainMeasure).toBe("mitigate");
  });
  it("structural improvement (VF×0.5) only for poor/fair condition and never for imputed data", () => {
    const effects = (extra: object) => find(assignZoneMeasures(highZone(extra), cfg, PROFILE), "C1")?.effects;
    expect(effects({ structuralCondition: "Malo" })).toEqual(["reduced_hazard", "reduced_physical_vulnerability"]);
    expect(effects({ structuralCondition: "Regular" })).toContain("reduced_physical_vulnerability");
    expect(effects({ structuralCondition: "Bueno" })).toEqual(["reduced_hazard"]);
    expect(effects({ structuralCondition: "Sin dato", flags: ["imputed_data"] })).not.toContain("reduced_physical_vulnerability");
  });
  it("R3 monitors new unvisited constructions, informal ≥ medium and imputed ≥ high; no score change", () => {
    const z = [
      property("N", "Z", LOW, { flags: ["new_construction_unvisited"] }),
      property("I", "Z", MEDIUM, { occupancyType: "Informal" }),
      property("IL", "Z", LOW, { occupancyType: "Informal" }),
      property("D", "Z", HIGH, { flags: ["imputed_data"] }),
      property("DM", "Z", MEDIUM, { flags: ["imputed_data"] }),
    ];
    const a = assignZoneMeasures(z, cfg, PROFILE);
    expect(find(a, "N")?.measures).toEqual(["monitor_control"]);
    expect(find(a, "N")?.effects).toEqual([]);
    expect(find(a, "I")?.measures).toEqual(["monitor_control", "communicate"]);
    expect(find(a, "IL")).toBeUndefined();
    expect(find(a, "D")?.measures).toContain("monitor_control");
    expect(find(a, "DM")?.measures).toEqual(["communicate"]);
  });
});

describe("plan by zone", () => {
  // ZA: 1 relocatable critical + 1 mitigable critical; ZB: 1 critical; ZC: medium and low only.
  const ed = edition([
    property("A1", "ZA", CRITICAL, { watercourseDistanceM: 10, people: 5, childrenUnder5: 2 }),
    property("A2", "ZA", CRITICAL, { people: 3, structuralCondition: "Malo", olderAdults: 1 }),
    property("A3", "ZA", MEDIUM),
    property("B1", "ZB", CRITICAL, { people: 2 }),
    property("B2", "ZB", LOW), property("B3", "ZB", LOW), property("B4", "ZB", LOW), property("B5", "ZB", LOW),
    property("C1", "ZC", MEDIUM), property("C2", "ZC", LOW),
  ]);

  it("orders zones by priority index (docs/sdd/10) and numbers the priority", () => {
    const p = buildPlan(ed);
    expect(p.zones.map((z) => z.zoneId)).toEqual(["ZA", "ZB", "ZC"]);
    expect(p.zones.map((z) => z.priority)).toEqual([1, 2, 3]);
    const ip = (z: string) => priorityIndex(ed.properties.filter((p) => p.zoneId === z));
    // ZA: 68.4·(1+2/5) + 68.4·(1+1/3); ZB: 68.4·1; ZC: no high/critical → 0.
    expect(ip("ZA")).toBeCloseTo(68.4 * 1.4 + 68.4 * (1 + 1 / 3), 8);
    expect(p.zones[0].priorityIndex).toBeCloseTo(ip("ZA"), 10);
    expect(p.zones[2].priorityIndex).toBe(0);
  });
  it("breaks ties by more critical, then more people, then zone code", () => {
    const tie = edition([
      property("X1", "ZY", CRITICAL, { people: 1 }), property("X2", "ZX", CRITICAL, { people: 1 }), property("P1", "ZP", CRITICAL, { people: 1 }),
    ]);
    expect(buildPlan(tie).zones.map((z) => z.zoneId)).toEqual(["ZP", "ZX", "ZY"]);
    const morePeople = edition([property("X1", "ZY", CRITICAL, { people: 1 }), property("X2", "ZX", CRITICAL, { people: 9 })]);
    expect(buildPlan(morePeople).zones.map((z) => z.zoneId)).toEqual(["ZX", "ZY"]);
  });
  it("computes the ZA target: 2 critical drop, 8 people, one by relocation and one by mitigation", () => {
    const za = buildPlan(ed).zones.find((z) => z.zoneId === "ZA");
    expect(za?.target).toMatchObject({
      criticalBefore: 2, criticalAfter: 0, criticalLowered: 2, propertiesLowered: 2, peopleLowered: 8,
      propertiesLoweredByRelocation: 1, propertiesLoweredByMitigation: 1,
      criticalPeopleBefore: 8, criticalPeopleAfter: 0, provenance: "projected_scenario",
    });
    expect(za?.target.vulnerableCriticalBefore).toEqual({ childrenUnder5: 2, olderAdults: 1, peopleWithDisability: 0 });
    expect(za?.target.vulnerableCriticalAfter).toEqual({ childrenUnder5: 0, olderAdults: 0, peopleWithDisability: 0 });
  });
  it("compares the same critical cohort, excludes non-mitigable sites, and reports partial costs", () => {
    const references = parseCostReferences(readFileSync("data/costos_referencia.csv", "utf-8"));
    const za = buildPlan(ed, { costReferences: references }).zones.find((z) => z.zoneId === "ZA")!;
    expect(za.interventionComparison).toMatchObject({
      criticalProperties: 2,
      mitigate: { propertiesTreated: 1, peopleProtected: 3, criticalLowered: 1, cost: { complete: false } },
      relocate: { propertiesTreated: 2, peopleProtected: 8, criticalLowered: 2, cost: { complete: true } },
    });
    expect(za.interventionComparison.relocate.cost?.knownTotalCop).toBeGreaterThan(
      za.interventionComparison.mitigate.cost?.knownTotalCop ?? 0,
    );
    const projected = buildPlan(ed, { factors: { hazard: 1, physicalVulnerability: 1 } }).zones[0];
    expect(projected.interventionComparison.mitigate).toMatchObject({ propertiesTreated: 1, peopleProtected: 0, criticalLowered: 0 });
  });
  it("propertiesLowered also counts high properties that drop a level (criticalLowered does not)", () => {
    const plan = buildPlan(edition([
      property("C", "Z", CRITICAL), property("H", "Z", HIGH), property("L", "Z", LOW, { people: 3 }),
    ]));
    expect(plan.zones[0].target).toMatchObject({
      criticalLowered: 1, criticalPeopleLowered: 4, propertiesLowered: 2, peopleLowered: 8,
    });
    expect(plan.summary.target.criticalPeopleLowered).toBe(4);
    expect(plan.peopleByLevelBefore).toEqual({ low: 3, medium: 0, high: 4, critical: 4 });
  });
  it("A2 mitigated with poor condition: 68.4 → 28.08; the relocated one keeps physical risk", () => {
    const za = buildPlan(ed).zones.find((z) => z.zoneId === "ZA");
    const a1 = za?.details.find((d) => d.propertyId === "A1");
    const a2 = za?.details.find((d) => d.propertyId === "A2");
    expect(a2?.scoreAfter).toBeCloseTo(28.08, 10);
    expect(a2?.levelAfter).toBe("medium");
    expect(a2?.levelDrops).toBe(true);
    expect(a1?.scoreAfter).toBe(0);
    expect(a1?.physicalRiskPersists).toBe(true);
    expect(a2?.physicalRiskPersists).toBe(false);
  });
  it("a zone without physical measures gets communication and no reduction", () => {
    const zc = buildPlan(ed).zones.find((z) => z.zoneId === "ZC");
    expect(zc?.measure).toBe("communicate");
    expect(zc?.target.propertiesLowered).toBe(0);
    expect(zc?.rule.startsWith("R4")).toBe(true);
  });
  it("the zone's main measure is set by high/critical risk, not by the number of medium properties", () => {
    const e = edition([
      property("C1", "Z", CRITICAL, { watercourseDistanceM: 10 }), property("C2", "Z", CRITICAL, { watercourseDistanceM: 10 }),
      ...Array.from({ length: 6 }, (_, k) => property(`M${k}`, "Z", MEDIUM)),
    ]);
    expect(buildPlan(e).zones[0].measure).toBe("relocate");
  });
  it("the cited rule includes its id and the configured threshold, not fixed values", () => {
    const custom = { ...cfg, mitigateMinShare: 0.3 };
    const zb = buildPlan(ed, {}, custom).zones.find((z) => z.zoneId === "ZB");
    // ZB: 1 of 5 = 20 % < 30 % → still mitigates the critical property.
    expect(zb?.rules.some((r) => r.id === "R2")).toBe(true);
    const za = buildPlan(ed, {}, custom).zones.find((z) => z.zoneId === "ZA");
    expect(za?.rules.find((r) => r.id === "R2")?.description).toContain("30.0 %");
  });
  it("orders and numbers the zone's properties by score", () => {
    const za = buildPlan(ed).zones.find((z) => z.zoneId === "ZA");
    expect(za?.details.map((d) => d.order)).toEqual([1, 2, 3]);
    expect(za?.details.map((d) => d.propertyId)).toEqual(["A1", "A2", "A3"]); // 68.4, 68.4 (more people first), 25
  });
  it("counts reachable households and technical visits", () => {
    const e = edition([
      property("M", "Z", MEDIUM, { households: 2, householdsAcceptingNotifications: 1 }),
      property("N", "Z", LOW, { flags: ["new_construction_unvisited"] }),
    ]);
    const z = buildPlan(e).zones[0];
    expect(z.reachableHouseholds).toBe(1);
    expect(z.technicalVisits).toBe(1);
    expect(z.propertyCount).toBe(2);
  });
  it("reports hazard type, zone name and level counts over every property of the selected zones", () => {
    const p = buildPlan({ ...ed, zoneNames: { ZA: "Arroyo A" } });
    expect(p.zones[0]).toMatchObject({ zoneName: "Arroyo A", hazardType: "flood" });
    expect(p.levelCountsBefore).toEqual({ low: 5, medium: 2, high: 0, critical: 3 });
    expect(p.levelCountsAfter.critical).toBe(0);
    expect(p.changes.map((c) => c.propertyId)).toEqual(["A1", "A2", "B1"]);
  });
  it("is deterministic", () => {
    expect(buildPlan(ed)).toEqual(buildPlan(ed));
  });
  it("stronger factors do not reduce level drops (monotonicity) and sensitivity is ordered", () => {
    const strong = buildPlan(ed, { factors: { hazard: 0.3, physicalVulnerability: 0.3 } }).summary.target.propertiesLowered;
    const base = buildPlan(ed).summary.target.propertiesLowered;
    const weak = buildPlan(ed, { factors: { hazard: 0.95, physicalVulnerability: 0.95 } }).summary.target.propertiesLowered;
    expect(strong).toBeGreaterThanOrEqual(base);
    expect(base).toBeGreaterThanOrEqual(weak);
    const [opt, b, cons] = buildPlan(ed).summary.sensitivity;
    expect([opt.label, b.label, cons.label]).toEqual(["optimistic", "base", "conservative"]);
    expect(opt.criticalAfter).toBeLessThanOrEqual(b.criticalAfter);
    expect(b.criticalAfter).toBeLessThanOrEqual(cons.criticalAfter);
    expect(b.propertiesLowered).toBe(base);
  });
  it("filtering zones limits plan and target but keeps the global priority", () => {
    const p = buildPlan(ed, { zoneIds: ["ZB"] });
    expect(p.zones).toHaveLength(1);
    expect(p.zones[0].priority).toBe(2);
    expect(p.summary.target.criticalBefore).toBe(1);
    expect(p.levelCountsBefore).toEqual({ low: 4, medium: 0, high: 0, critical: 1 });
  });
  it("the summary adds up the zones", () => {
    const p = buildPlan(ed);
    expect(p.summary.target.criticalBefore).toBe(3);
    expect(p.summary.target.propertiesLowered).toBe(p.zones.reduce((s, z) => s + z.target.propertiesLowered, 0));
    expect(p.summary.zoneCount).toBe(3);
    expect(p.summary.assumptions).toEqual(p.assumptions);
  });
});

describe("costing (fictitious reference costs)", () => {
  const refs = parseCostReferences(readFileSync(new URL("../../data/costos_referencia.csv", import.meta.url), "utf-8"));
  const ed = edition([
    property("A1", "Z", CRITICAL, { watercourseDistanceM: 10 }),
    property("A2", "Z", CRITICAL, { structuralCondition: "Malo" }),
    property("N", "Z", LOW, { flags: ["new_construction_unvisited"] }),
  ]);

  it("reads the 8 CSV rows", () => {
    expect(refs).toHaveLength(8);
    expect(refs[0].referenceCostCop).toBe(135000000);
  });
  it("costs relocation, improvement and visit; works stay unestimated without meters", () => {
    const z = buildPlan(ed, { costReferences: refs }).zones[0];
    const item = (prefix: string) => z.cost?.lines.find((l) => l.item.startsWith(prefix));
    expect(item("Reubicación")?.subtotalCop).toBe(135000000);
    expect(item("Mejoramiento")?.subtotalCop).toBe(28000000);
    expect(item("Visita")?.subtotalCop).toBe(350000);
    expect(item("Obra de control")?.subtotalCop).toBeNull();
    expect(z.cost?.complete).toBe(false);
    expect(z.cost?.knownTotalCop).toBe(135000000 + 28000000 + 350000);
  });
  it("with supplied linear meters, estimates the works and the cost is complete", () => {
    const z = buildPlan(ed, { costReferences: refs, workQuantities: { Z: { linearMeters: 10 } } }).zones[0];
    expect(z.cost?.lines.find((l) => l.item.startsWith("Obra de control"))?.subtotalCop).toBe(10 * 18000000);
    expect(z.cost?.complete).toBe(true);
  });
  it("does not invent costs when no references are given", () => {
    expect(buildPlan(ed).zones[0].cost).toBeNull();
    expect(buildPlan(ed).summary.cost).toBeNull();
  });
  it("adds costs of several zones by item", () => {
    const a = costZone("flood", [{ propertyId: "1", mainMeasure: "relocate", measures: ["relocate"], rules: ["R1"], effects: ["zero_exposure"] }], refs, undefined);
    const total = sumCosts([a, a]);
    expect(total?.knownTotalCop).toBe(270000000);
    expect(total?.lines[0].quantity).toBe(2);
  });
});
