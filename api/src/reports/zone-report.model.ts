import { MEASURE_LABEL } from "../plan/plan.engine.js";
import {
  type AppliedRule, type LevelCounts, MEASURES, type Measure, type PlanResult, type PlanZoneDetail, RISK_LEVELS, type RiskLevel,
} from "../plan/types.js";

export const LEVEL_LABEL: Record<RiskLevel, string> = { low: "Bajo", medium: "Medio", high: "Alto", critical: "Crítico" };
/** Same colors as web/src/theme/tokens.ts (contrast-checked there). */
export const LEVEL_COLOR: Record<RiskLevel, string> = { low: "#3A7CA5", medium: "#B88700", high: "#D4551F", critical: "#8E1B3A" };
export const HAZARD_LABEL: Record<string, string> = { flood: "Inundación", landslide: "Deslizamiento", wildfire: "Incendio forestal" };
export { MEASURE_LABEL };

export const TOP_PROPERTIES = 15;

export interface MeasureLine {
  measure: Measure;
  label: string;
  ruleId: string;
  /** Properties whose main measure is this one. */
  properties: number;
  people: number;
  description: string;
}

export interface FieldVisitCounts {
  done: number;
  pending: number;
}

export interface ZoneReportModel {
  generatedAt: Date;
  ingestionId: string;
  methodId: string;
  planId: string;
  zone: PlanZoneDetail;
  zoneCount: number;
  hazardLabel: string;
  levelsBefore: LevelCounts;
  levelsAfter: LevelCounts;
  totalProperties: number;
  measures: MeasureLine[];
  topProperties: PlanZoneDetail["details"];
  assumptionsNote: string;
  visits: FieldVisitCounts | null;
}

const RULE_ID: Record<Measure, string> = { relocate: "R1", mitigate: "R2", monitor_control: "R3", communicate: "R4" };

/**
 * Report data for one zone. `zonePlan` is the plan restricted to the zone (its level counts cover every property
 * of the zone, not only those with a measure); `zoneCount` is the number of zones in the full plan.
 */
export function buildZoneReportModel(zonePlan: PlanResult, zoneCount: number, visits: FieldVisitCounts | null,
  generatedAt = new Date()): ZoneReportModel {
  const zone = zonePlan.zones[0];
  if (!zone) throw new Error("zonePlan has no zone");
  const byRule = new Map<Measure, AppliedRule>(zone.rules.map((r) => [r.measure, r]));
  const measures = MEASURES.map((m): MeasureLine => {
    const main = zone.details.filter((d) => d.mainMeasure === m);
    const rule = byRule.get(m);
    return {
      measure: m, label: MEASURE_LABEL[m], ruleId: RULE_ID[m],
      properties: main.length, people: main.reduce((s, d) => s + d.people, 0),
      description: rule?.description ?? "No aplica en esta zona con los supuestos vigentes.",
    };
  });
  const totalProperties = RISK_LEVELS.reduce((s, l) => s + zonePlan.levelCountsBefore[l], 0);
  return {
    generatedAt, ingestionId: zonePlan.ingestionId, methodId: zonePlan.methodId, planId: zonePlan.planId, zone, zoneCount,
    hazardLabel: zone.hazardType ? HAZARD_LABEL[zone.hazardType] ?? zone.hazardType : "Sin dato",
    levelsBefore: zonePlan.levelCountsBefore, levelsAfter: zonePlan.levelCountsAfter, totalProperties, measures,
    topProperties: zone.details.slice(0, TOP_PROPERTIES), assumptionsNote: zonePlan.assumptions.note, visits,
  };
}

export const pct = (part: number, total: number) => (total > 0 ? `${((part / total) * 100).toFixed(1)} %` : "0 %");

export function cop(v: number | null): string {
  if (v === null) return "Sin costo de referencia";
  return `$ ${Math.round(v).toLocaleString("es-CO")} COP`;
}

/** "9 de diciembre de 2026, 16:49" in Bogotá time. */
export function bogotaDate(d: Date): string {
  return new Intl.DateTimeFormat("es-CO", { timeZone: "America/Bogota", dateStyle: "long", timeStyle: "short" }).format(d);
}
