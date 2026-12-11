import { PLAN_1_CONFIG } from "./config.js";
import { costZone, sumCosts } from "./costs.js";
import { assignZoneMeasures, highCriticalShare, isAtLeast, mitigationEffects, nonMitigableReason } from "./rules.js";
import { simulateProperty } from "./simulation.js";
import type {
  AppliedRule, HazardType, InterventionComparison, InterventionScenario, LevelCounts, Measure, MeasureAssignment, PlanAssumptions, PlanConfig, PlanOptions, PlanProperty,
  PlanResult, PlanZoneDetail, PropertyLevelChange, PropertyRisk, PropertySimulation, ReductionTarget, RiskEdition, RiskFactors,
  SensitivityScenario, VulnerablePeople, WorkQuantities, CostReference,
} from "./types.js";
import { HAZARD_TYPES, MEASURES } from "./types.js";

const NO_VULNERABLE: VulnerablePeople = { childrenUnder5: 0, olderAdults: 0, peopleWithDisability: 0 };

export function zoneIdsOf(e: RiskEdition): string[] {
  return [...new Set(e.properties.map((p) => p.zoneId))].sort();
}

export function mergeFactors(base: RiskFactors, extra?: Partial<RiskFactors>): RiskFactors {
  return {
    hazard: extra?.hazard ?? base.hazard,
    physicalVulnerability: extra?.physicalVulnerability ?? base.physicalVulnerability,
  };
}

/** Most frequent hazard of the zone (one per zone in the sample; tie: alphabetical). */
function dominantHazard(properties: PropertyRisk[]): string {
  const count = new Map<string, number>();
  for (const p of properties) count.set(p.hazardType, (count.get(p.hazardType) ?? 0) + 1);
  return [...count.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] ?? "";
}

function vulnerableShare(p: PropertyRisk): number {
  if (p.people <= 0) return 0;
  return Math.min(1, (p.childrenUnder5 + p.olderAdults + p.peopleWithDisability) / p.people);
}

/** IP = Σ score(i) × (1 + vulnerable share(i)) over high and critical properties (docs/sdd/10). */
export function priorityIndex(properties: PropertyRisk[]): number {
  return properties.filter((p) => isAtLeast(p.level, "high")).reduce((s, p) => s + p.score * (1 + vulnerableShare(p)), 0);
}

function sumVulnerable(properties: PropertyRisk[]): VulnerablePeople {
  return properties.reduce(
    (s, p) => ({
      childrenUnder5: s.childrenUnder5 + p.childrenUnder5,
      olderAdults: s.olderAdults + p.olderAdults,
      peopleWithDisability: s.peopleWithDisability + p.peopleWithDisability,
    }),
    { ...NO_VULNERABLE },
  );
}

function addVulnerable(a: VulnerablePeople, b: VulnerablePeople): VulnerablePeople {
  return {
    childrenUnder5: a.childrenUnder5 + b.childrenUnder5,
    olderAdults: a.olderAdults + b.olderAdults,
    peopleWithDisability: a.peopleWithDisability + b.peopleWithDisability,
  };
}

/** Zone reduction target: properties and people that drop a level, and critical before/after. */
export function computeTarget(
  properties: PropertyRisk[], sims: Map<string, PropertySimulation>, assignments: Map<string, MeasureAssignment> = new Map(),
): ReductionTarget {
  const criticalBefore = properties.filter((p) => p.level === "critical");
  const criticalRelocated = criticalBefore.filter((p) => assignments.get(p.propertyId)?.mainMeasure === "relocate").length;
  const criticalMitigated = criticalBefore.filter((p) => assignments.get(p.propertyId)?.mainMeasure === "mitigate").length;
  const criticalAfter = properties.filter((p) => (sims.get(p.propertyId)?.levelAfter ?? p.level) === "critical");
  const lowered = properties.filter((p) => sims.get(p.propertyId)?.levelDrops === true);
  const leftCritical = lowered.filter((p) => p.level === "critical");
  const byRelocation = lowered.filter((p) => sims.get(p.propertyId)?.physicalRiskPersists === true);
  return {
    criticalBefore: criticalBefore.length,
    criticalAfter: criticalAfter.length,
    criticalMitigated,
    criticalRelocated,
    criticalLowered: leftCritical.length,
    criticalPeopleLowered: leftCritical.reduce((sum, property) => sum + property.people, 0),
    propertiesLowered: lowered.length,
    peopleLowered: lowered.reduce((s, p) => s + p.people, 0),
    propertiesLoweredByMitigation: lowered.length - byRelocation.length,
    propertiesLoweredByRelocation: byRelocation.length,
    criticalPeopleBefore: criticalBefore.reduce((s, p) => s + p.people, 0),
    criticalPeopleAfter: criticalAfter.reduce((s, p) => s + p.people, 0),
    vulnerableCriticalBefore: sumVulnerable(criticalBefore),
    vulnerableCriticalAfter: sumVulnerable(criticalAfter),
    provenance: "projected_scenario",
  };
}

export function sumTargets(targets: ReductionTarget[]): ReductionTarget {
  const empty: ReductionTarget = {
    criticalBefore: 0, criticalAfter: 0, criticalMitigated: 0, criticalRelocated: 0, criticalLowered: 0, criticalPeopleLowered: 0, propertiesLowered: 0, peopleLowered: 0,
    propertiesLoweredByMitigation: 0, propertiesLoweredByRelocation: 0, criticalPeopleBefore: 0, criticalPeopleAfter: 0,
    vulnerableCriticalBefore: { ...NO_VULNERABLE }, vulnerableCriticalAfter: { ...NO_VULNERABLE }, provenance: "projected_scenario",
  };
  return targets.reduce<ReductionTarget>((s, t) => ({
    criticalBefore: s.criticalBefore + t.criticalBefore,
    criticalAfter: s.criticalAfter + t.criticalAfter,
    criticalMitigated: s.criticalMitigated + t.criticalMitigated,
    criticalRelocated: s.criticalRelocated + t.criticalRelocated,
    criticalLowered: s.criticalLowered + t.criticalLowered,
    criticalPeopleLowered: s.criticalPeopleLowered + t.criticalPeopleLowered,
    propertiesLowered: s.propertiesLowered + t.propertiesLowered,
    peopleLowered: s.peopleLowered + t.peopleLowered,
    propertiesLoweredByMitigation: s.propertiesLoweredByMitigation + t.propertiesLoweredByMitigation,
    propertiesLoweredByRelocation: s.propertiesLoweredByRelocation + t.propertiesLoweredByRelocation,
    criticalPeopleBefore: s.criticalPeopleBefore + t.criticalPeopleBefore,
    criticalPeopleAfter: s.criticalPeopleAfter + t.criticalPeopleAfter,
    vulnerableCriticalBefore: addVulnerable(s.vulnerableCriticalBefore, t.vulnerableCriticalBefore),
    vulnerableCriticalAfter: addVulnerable(s.vulnerableCriticalAfter, t.vulnerableCriticalAfter),
    provenance: "projected_scenario",
  }), empty);
}

function simulateAll(
  properties: PropertyRisk[], assignments: Map<string, MeasureAssignment>, e: RiskEdition, factors: RiskFactors,
): Map<string, PropertySimulation> {
  return new Map(properties.map((p) => [p.propertyId, simulateProperty(p, assignments.get(p.propertyId), e.profile, factors)]));
}

/** Compare alternatives against the same set of baseline critical properties. */
function compareInterventions(
  properties: PropertyRisk[], edition: RiskEdition, cfg: PlanConfig,
  refs?: CostReference[], works?: WorkQuantities,
): InterventionComparison {
  const critical = properties.filter(property => property.level === "critical");

  function project(measure: "mitigate" | "relocate"): InterventionScenario {
    const assignments = new Map<string, MeasureAssignment>();
    const byHazard = new Map<string, MeasureAssignment[]>();
    for (const property of critical) {
      if (measure === "mitigate" && nonMitigableReason(property, cfg) !== null) continue;
      const assignment: MeasureAssignment = {
        propertyId: property.propertyId,
        mainMeasure: measure,
        measures: [measure],
        rules: [],
        effects: measure === "mitigate" ? mitigationEffects(property, cfg) : ["zero_exposure"],
      };
      assignments.set(property.propertyId, assignment);
      const group = byHazard.get(property.hazardType) ?? [];
      group.push(assignment);
      byHazard.set(property.hazardType, group);
    }
    const target = computeTarget(critical, simulateAll(critical, assignments, edition, cfg.factors));
    const cost = refs === undefined ? null : sumCosts([...byHazard].map(([hazard, group]) =>
      costZone(hazard, group, refs, byHazard.size === 1 ? works : undefined)));
    return {
      propertiesTreated: assignments.size,
      peopleProtected: target.criticalPeopleLowered,
      criticalLowered: target.criticalLowered,
      cost,
    };
  }

  return { criticalProperties: critical.length, mitigate: project("mitigate"), relocate: project("relocate") };
}

/**
 * ±s % on the works' effect. Each scenario re-decides the measures with its own factors (R1 relocates what the works
 * cannot bring below critical), so a pessimistic scenario shows how many more relocations the plan would need.
 */
function sensitivityScenarios(
  properties: PropertyRisk[], e: RiskEdition, cfg: PlanConfig,
): SensitivityScenario[] {
  const s = cfg.sensitivity;
  const f = cfg.factors;
  const clamp = (x: number) => Math.min(1, Math.max(0, x));
  const variants: Array<[SensitivityScenario["label"], RiskFactors]> = [
    ["optimistic", { hazard: clamp(f.hazard * (1 - s)), physicalVulnerability: clamp(f.physicalVulnerability * (1 - s)) }],
    ["base", f],
    ["conservative", { hazard: clamp(f.hazard * (1 + s)), physicalVulnerability: clamp(f.physicalVulnerability * (1 + s)) }],
  ];
  return variants.map(([label, factors]) => {
    const scenarioCfg: PlanConfig = { ...cfg, factors };
    const assignments = new Map(assignZoneMeasures(properties, scenarioCfg, e.profile).map((a) => [a.propertyId, a]));
    const t = computeTarget(properties, simulateAll(properties, assignments, e, factors), assignments);
    return {
      label, factors, criticalAfter: t.criticalAfter, criticalMitigated: t.criticalMitigated, criticalRelocated: t.criticalRelocated,
      propertiesLowered: t.propertiesLowered, peopleLowered: t.peopleLowered,
    };
  });
}

export function sumScenarios(list: SensitivityScenario[][]): SensitivityScenario[] {
  if (list.length === 0) return [];
  return list[0].map((first, idx) => ({
    ...first,
    criticalAfter: list.reduce((s, l) => s + l[idx].criticalAfter, 0),
    criticalMitigated: list.reduce((s, l) => s + l[idx].criticalMitigated, 0),
    criticalRelocated: list.reduce((s, l) => s + l[idx].criticalRelocated, 0),
    propertiesLowered: list.reduce((s, l) => s + l[idx].propertiesLowered, 0),
    peopleLowered: list.reduce((s, l) => s + l[idx].peopleLowered, 0),
  }));
}

function emptyCounts(): LevelCounts {
  return { low: 0, medium: 0, high: 0, critical: 0 };
}

/** User-facing measure names (Spanish, shown in the rule text). */
export const MEASURE_LABEL: Record<Measure, string> = {
  relocate: "Reubicar", mitigate: "Mitigar", monitor_control: "Vigilar y controlar la ocupación", communicate: "Comunicar",
};
const RULE_ID: Record<Measure, string> = { relocate: "R1", mitigate: "R2", monitor_control: "R3", communicate: "R4" };

function describeRule(measure: Measure, cfg: PlanConfig, share: number, n: number): string {
  const t = cfg.relocationThresholds;
  const pct = (x: number) => `${(x * 100).toFixed(1)} %`;
  switch (measure) {
    case "relocate":
      return `${MEASURE_LABEL[measure]}: ${n} inmueble(s) críticos cuando la amenaza no se considera mitigable en el sitio (cauce ≤ ${t.maxWatercourseDistanceM} m, pendiente ≥ ${t.minSlopePct} % o vegetación ≤ ${t.maxVegetationDistanceM} m), o cuando la mitigación base no basta para salir de crítico. Exposición a 0; el riesgo físico del inmueble original persiste.`;
    case "mitigate":
      return `${MEASURE_LABEL[measure]}: ${pct(share)} de los inmuebles de la zona son críticos o altos. Se mitigan los críticos sin reubicación y los altos si la zona alcanza ${pct(cfg.mitigateMinShare)}; obra de control (amenaza ×${cfg.factors.hazard}) y mejoramiento estructural (vulnerabilidad física ×${cfg.factors.physicalVulnerability}) en ${n} inmueble(s). Coeficientes: supuestos declarados.`;
    case "monitor_control":
      return `${MEASURE_LABEL[measure]}: ${n} inmueble(s) con construcción nueva sin visita, ocupación informal en nivel medio o más, o dato imputado en nivel alto o más. Genera visita técnica; no cambia el puntaje (D-010).`;
    case "communicate":
      return `${MEASURE_LABEL[measure]}: ${n} inmueble(s) de nivel medio o más sin medida física aplicada. Cuenta hogares alcanzables; no cambia el puntaje (D-010).`;
  }
}

/** Plan by zone: which properties, with which measure and in which order, plus the before/after simulation. */
export function buildPlan(e: RiskEdition, options: PlanOptions = {}, base: PlanConfig = PLAN_1_CONFIG): PlanResult {
  const cfg: PlanConfig = { ...base, factors: mergeFactors(base.factors, options.factors) };

  const byZone = new Map<string, PropertyRisk[]>();
  for (const p of e.properties) byZone.set(p.zoneId, [...(byZone.get(p.zoneId) ?? []), p]);

  const computed = [...byZone.entries()].map(([zoneId, properties]) => {
    // What-if factors measure the performance of the same recommended plan.
    const assignmentList = assignZoneMeasures(properties, base, e.profile);
    const assignments = new Map(assignmentList.map((a) => [a.propertyId, a]));
    const sims = simulateAll(properties, assignments, e, cfg.factors);
    const share = highCriticalShare(properties);
    const byId = new Map(properties.map((p) => [p.propertyId, p]));

    const rules: AppliedRule[] = MEASURES.flatMap((m) => {
      const withMeasure = assignmentList.filter((a) => a.measures.includes(m));
      if (withMeasure.length === 0) return [];
      return [{
        id: RULE_ID[m], measure: m, description: describeRule(m, cfg, share, withMeasure.length),
        propertyCount: withMeasure.length,
        peopleCount: withMeasure.reduce((s, a) => s + (byId.get(a.propertyId)?.people ?? 0), 0),
      }];
    });

    // Prefer the most frequent measure among critical properties, then high properties. Ties follow rule order.
    const highCritical = assignmentList.filter((a) => isAtLeast(byId.get(a.propertyId)?.level ?? "low", "high"));
    const critical = highCritical.filter((a) => byId.get(a.propertyId)?.level === "critical");
    const pool = critical.length > 0 ? critical : highCritical.length > 0 ? highCritical : assignmentList;
    const counts = MEASURES.map((m) => ({ m, n: pool.filter((a) => a.mainMeasure === m).length }));
    const best = counts.reduce((a, b) => (b.n > a.n ? b : a));
    const measure: Measure = best.n > 0 ? best.m : "communicate"; // every zone gets at least communication (docs/sdd/10)
    const mainRule = rules.find((r) => r.measure === measure);
    const rule = mainRule
      ? `${mainRule.id} · ${mainRule.description}`
      : `R4 · ${MEASURE_LABEL.communicate}: sin inmuebles que requieran medida física; se comunica la situación de la zona.`;

    const details: PlanProperty[] = assignmentList
      .map((a) => ({ a, p: byId.get(a.propertyId) as PropertyRisk, s: sims.get(a.propertyId) as PropertySimulation }))
      .sort((x, y) => y.p.score - x.p.score || y.p.people - x.p.people || x.p.propertyId.localeCompare(y.p.propertyId))
      .map(({ a, p, s }, idx) => ({
        propertyId: p.propertyId, order: idx + 1, mainMeasure: a.mainMeasure, measures: a.measures, rules: a.rules,
        scoreBefore: s.scoreBefore, levelBefore: s.levelBefore, scoreAfter: s.scoreAfter, levelAfter: s.levelAfter,
        levelDrops: s.levelDrops, physicalRiskPersists: s.physicalRiskPersists, people: p.people,
      }));

    const communicated = assignmentList.filter((a) => a.measures.includes("communicate"));
    const hazard = dominantHazard(properties);
    const zone: PlanZoneDetail = {
      zoneId,
      ...(e.zoneNames?.[zoneId] ? { zoneName: e.zoneNames[zoneId] } : {}),
      ...((HAZARD_TYPES as readonly string[]).includes(hazard) ? { hazardType: hazard as HazardType } : {}),
      priority: 0,
      priorityIndex: priorityIndex(properties),
      measure, rule, rules,
      propertyCount: assignmentList.length,
      peopleCount: details.reduce((s, d) => s + d.people, 0),
      highCriticalProperties: properties.filter((p) => isAtLeast(p.level, "high")).length,
      highCriticalShare: share,
      target: computeTarget(properties, sims, assignments),
      sensitivity: sensitivityScenarios(properties, e, cfg),
      cost: options.costReferences ? costZone(hazard, assignmentList, options.costReferences, options.workQuantities?.[zoneId]) : null,
      reachableHouseholds: communicated.reduce((s, a) => s + (byId.get(a.propertyId)?.householdsAcceptingNotifications ?? 0), 0),
      technicalVisits: assignmentList.filter((a) => a.measures.includes("monitor_control")).length,
      interventionComparison: compareInterventions(properties, e, cfg, options.costReferences, options.workQuantities?.[zoneId]),
      details,
    };
    return { zone, sims: [...sims.values()] };
  });

  // Intervention order: IP desc; tie: more critical, then more people, then zone code.
  computed.sort((a, b) =>
    b.zone.priorityIndex - a.zone.priorityIndex || b.zone.target.criticalBefore - a.zone.target.criticalBefore
    || b.zone.peopleCount - a.zone.peopleCount || a.zone.zoneId.localeCompare(b.zone.zoneId));
  computed.forEach((c, idx) => { c.zone.priority = idx + 1; });

  const filter = options.zoneIds && options.zoneIds.length > 0 ? new Set(options.zoneIds) : null;
  const selected = computed.filter((c) => filter === null || filter.has(c.zone.zoneId));
  const zones = selected.map((c) => c.zone);

  const levelCountsBefore = emptyCounts();
  const levelCountsAfter = emptyCounts();
  const peopleByLevelBefore = emptyCounts();
  for (const { zone } of selected) {
    for (const property of byZone.get(zone.zoneId) ?? []) peopleByLevelBefore[property.level] += property.people;
  }
  const changes: PropertyLevelChange[] = [];
  for (const s of selected.flatMap((c) => c.sims)) {
    levelCountsBefore[s.levelBefore]++;
    levelCountsAfter[s.levelAfter]++;
    if (s.levelAfter !== s.levelBefore) changes.push({ propertyId: s.propertyId, levelBefore: s.levelBefore, levelAfter: s.levelAfter });
  }
  changes.sort((a, b) => a.propertyId.localeCompare(b.propertyId));

  const assumptions: PlanAssumptions = {
    factors: cfg.factors,
    relocationThresholds: cfg.relocationThresholds,
    mitigateMinShare: cfg.mitigateMinShare,
    note: "Umbrales y coeficientes son supuestos provisionales (docs/sdd/10), con sensibilidad ±20 %. La recomendación usa los factores base; la simulación proyecta resultados sin reasignar medidas.",
  };

  return {
    planId: cfg.planId,
    ingestionId: e.ingestionId,
    methodId: e.profile.methodId,
    assumptions,
    zones,
    summary: {
      zoneCount: zones.length,
      propertyCount: zones.reduce((s, z) => s + z.propertyCount, 0),
      peopleCount: zones.reduce((s, z) => s + z.peopleCount, 0),
      target: sumTargets(zones.map((z) => z.target)),
      sensitivity: sumScenarios(zones.map((z) => z.sensitivity)),
      cost: sumCosts(zones.map((z) => z.cost)),
      assumptions,
    },
    levelCountsBefore,
    levelCountsAfter,
    peopleByLevelBefore,
    changes,
  };
}
