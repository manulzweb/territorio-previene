import { Inject, Injectable } from "@nestjs/common";
import type { Pool } from "pg";
import { profileForRevision, riskProfile } from "../risk/risk-profile.js";
import { PG_POOL } from "../db/db.module.js";
import { EXPECTED_RISK_REVISION, RISK_METHOD_ID } from "./config.js";
import { type RiskPort, RiskProfileMismatchError, RiskUnavailableError } from "./risk.port.js";
import type { PropertyRisk, RiskComponents, RiskEdition, RiskLevel, RiskProfile } from "./types.js";
import { RISK_LEVELS } from "./types.js";

interface Row {
  property_id: string;
  score: string | number;
  level: string;
  components: Record<string, unknown> | null;
  flags: unknown;
  zone_id: string | null;
  hazard_type: string | null;
  people_count: number | null;
  is_imputed: boolean;
  new_construction_unvisited: boolean;
  data: Record<string, unknown>;
}

function num(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function text(v: unknown): string | null {
  return typeof v === "string" && v.trim() !== "" ? v : null;
}

function flagsOf(v: unknown): string[] {
  if (Array.isArray(v)) return v.filter((x): x is string => typeof x === "string");
  if (v && typeof v === "object") return Object.entries(v).filter(([, val]) => Boolean(val)).map(([k]) => k);
  return [];
}

function componentsOf(propertyId: string, c: Record<string, unknown> | null): RiskComponents {
  const r = {
    hazard: num(c?.hazard),
    physicalVulnerability: num(c?.physicalVulnerability),
    socialVulnerability: num(c?.socialVulnerability),
    exposure: num(c?.exposure),
  };
  if (r.hazard === null || r.physicalVulnerability === null || r.socialVulnerability === null || r.exposure === null) {
    throw new RiskUnavailableError(`risk_result.components incompleto para ${propertyId}.`);
  }
  return { hazard: r.hazard, physicalVulnerability: r.physicalVulnerability, socialVulnerability: r.socialVulnerability, exposure: r.exposure };
}

export interface CalibrationRow {
  revision: string;
  r_ref: number | string;
  profile: Record<string, unknown> | null;
}

/**
 * Builds the plan's RiskProfile from the Risk Engine's stored calibration (`risk_calibration`, 002_risk.sql).
 * `profile` = `{w1, w2, rRef, cortes: {medio, alto, critico}}` (engine snapshot; English `cuts` also accepted).
 * The table's `r_ref` column wins over `profile.rRef`. Nothing falls back to hard-coded values.
 */
export function profileFromCalibration(row: CalibrationRow, methodId: string, expectedRevision: string): RiskProfile {
  const legacyCompatible = methodId === riskProfile.id && expectedRevision === riskProfile.revision
    && profileForRevision(row.revision) !== undefined;
  if (row.revision !== expectedRevision && !legacyCompatible) {
    throw new RiskProfileMismatchError(`La calibración guardada es de la revisión ${row.revision}; el plan espera ${expectedRevision}.`);
  }
  const p = row.profile ?? {};
  const rawCuts = (p.cuts ?? p.cortes) as Record<string, unknown> | undefined;
  const values = {
    w1: num(p.w1),
    w2: num(p.w2),
    rRef: num(row.r_ref),
    medium: num(rawCuts?.medium ?? rawCuts?.medio),
    high: num(rawCuts?.high ?? rawCuts?.alto),
    critical: num(rawCuts?.critical ?? rawCuts?.critico),
  };
  const missing = Object.entries(values).filter(([, v]) => v === null).map(([k]) => k);
  if (missing.length > 0 || values.rRef === 0) {
    throw new RiskUnavailableError(`Calibración de riesgo incompleta (${missing.length > 0 ? missing.join(", ") : "rRef = 0"}).`);
  }
  return {
    methodId,
    w1: values.w1 as number,
    w2: values.w2 as number,
    rRef: values.rRef as number,
    cuts: { medium: values.medium as number, high: values.high as number, critical: values.critical as number },
  };
}

/**
 * Postgres adapter: reads `risk_result` (codex-risk) joined with `property` and `household` (claude-backend).
 * Profile (weights, R_ref, cuts) comes from the edition's stored calibration (`risk_calibration`), so the
 * plan recomputes on the same scale as the engine; `checkConsistency` still guards against drift.
 */
@Injectable()
export class PgRiskAdapter implements RiskPort {
  constructor(@Inject(PG_POOL) private readonly pool: Pool) {}

  async publishedEdition(): Promise<RiskEdition | null> {
    const published = await this.pool.query<{ id: string }>(
      "SELECT id FROM ingestion WHERE status = 'published' AND deleted_at IS NULL",
    );
    const ingestionId = published.rows[0]?.id;
    if (!ingestionId) return null;
    const methodId = RISK_METHOD_ID;

    let rows: Row[];
    let calibration: CalibrationRow | undefined;
    try {
      calibration = (await this.pool.query<CalibrationRow>(
        `SELECT revision, r_ref, profile FROM risk_calibration
          WHERE ingestion_id = $1 AND method_id = $2 AND deleted_at IS NULL`,
        [ingestionId, methodId],
      )).rows[0];
      rows = (await this.pool.query<Row>(
        `SELECT r.property_id, r.score, r.level, r.components, r.flags,
                p.zone_id, p.hazard_type, p.people_count, p.is_imputed, p.new_construction_unvisited, p.data
           FROM risk_result r
           JOIN property p ON p.ingestion_id = r.ingestion_id AND p.property_id = r.property_id
          WHERE r.ingestion_id = $1 AND r.method_id = $2 AND r.deleted_at IS NULL AND p.deleted_at IS NULL`,
        [ingestionId, methodId],
      )).rows;
    } catch (e) {
      if ((e as { code?: string }).code === "42P01") {
        throw new RiskUnavailableError("Las tablas del Risk Engine (risk_calibration, risk_result) no existen todavía.");
      }
      throw e;
    }
    if (!calibration) {
      throw new RiskUnavailableError(`La edición ${ingestionId} no tiene calibración de riesgo para ${methodId}.`);
    }
    const profile = profileFromCalibration(calibration, methodId, EXPECTED_RISK_REVISION);
    if (rows.length === 0) {
      throw new RiskUnavailableError(`La edición ${ingestionId} no tiene riesgo calculado para ${methodId}.`);
    }

    const households = await this.pool.query<{ property_id: string; households: string; accepting: string }>(
      `SELECT property_id, count(*) AS households, count(*) FILTER (WHERE accepts_notifications IS TRUE) AS accepting
         FROM household WHERE ingestion_id = $1 AND deleted_at IS NULL GROUP BY property_id`,
      [ingestionId],
    );
    const byProperty = new Map(households.rows.map((h) => [h.property_id, h]));

    const zones = await this.pool.query<{ zone_id: string; zone_name: string }>(
      `SELECT DISTINCT ON (zone_id) zone_id, feature->'properties'->>'zoneName' AS zone_name
         FROM zone_feature
        WHERE ingestion_id = $1 AND deleted_at IS NULL AND zone_id IS NOT NULL AND feature->'properties'->>'zoneName' IS NOT NULL
        ORDER BY zone_id`,
      [ingestionId],
    );
    const zoneNames = Object.fromEntries(zones.rows.map((z) => [z.zone_id, z.zone_name]));

    const properties: PropertyRisk[] = rows.map((r) => {
      if (!(RISK_LEVELS as readonly string[]).includes(r.level)) {
        throw new RiskUnavailableError(`Nivel desconocido "${r.level}" en risk_result para ${r.property_id}.`);
      }
      const flags = new Set(flagsOf(r.flags));
      if (r.is_imputed) flags.add("imputed_data");
      if (r.new_construction_unvisited) flags.add("new_construction_unvisited");
      const h = byProperty.get(r.property_id);
      const d = r.data;
      return {
        propertyId: r.property_id,
        zoneId: r.zone_id ?? "NO-ZONE",
        hazardType: r.hazard_type ?? "",
        score: Number(r.score),
        level: r.level as RiskLevel,
        components: componentsOf(r.property_id, r.components),
        flags: [...flags].sort(),
        people: r.people_count ?? (num(d.people_count) ?? num(d.num_personas)) ?? 0,
        childrenUnder5: (num(d.children_under_5) ?? num(d.menores_5)) ?? 0,
        olderAdults: (num(d.older_adults) ?? num(d.adultos_mayores)) ?? 0,
        peopleWithDisability: (num(d.people_with_disability) ?? num(d.personas_discapacidad)) ?? 0,
        households: Number(h?.households ?? 0),
        householdsAcceptingNotifications: Number(h?.accepting ?? 0),
        watercourseDistanceM: (num(d.watercourse_distance_m) ?? num(d.distancia_cauce_m)),
        vegetationDistanceM: (num(d.vegetation_distance_m) ?? num(d.distancia_vegetacion_m)),
        slopePct: (num(d.slope_pct) ?? num(d.pendiente_terreno_pct)),
        previousEvents: (num(d.previous_events) ?? num(d.eventos_previos)) ?? 0,
        occupancyType: (text(d.occupancy_type) ?? text(d.tipo_ocupacion)),
        structuralCondition: (text(d.structural_condition) ?? text(d.estado_estructural)),
      };
    });

    return { ingestionId, profile, properties, zoneNames };
  }
}
