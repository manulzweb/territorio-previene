import { Inject, Injectable } from "@nestjs/common";
import type { Pool } from "pg";
import { PG_POOL } from "../db/db.module.js";
import { OFICIAL_1_CUTS, OFICIAL_1_WEIGHTS } from "./config.js";
import { type RiskPort, RiskUnavailableError } from "./risk.port.js";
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

/** R_ref is not persisted: derived from uncapped rows (score < 100), where score = 100·R_raw/R_ref. */
export function deriveRRef(rows: Array<{ score: number; components: RiskComponents }>, w1: number, w2: number): number {
  const candidates = rows
    .filter((r) => r.score >= 10 && r.score < 100)
    .map((r) => (100 * r.components.hazard * (w1 * r.components.physicalVulnerability + w2 * r.components.socialVulnerability) * r.components.exposure) / r.score)
    .sort((a, b) => a - b);
  if (candidates.length === 0) throw new RiskUnavailableError("No hay inmuebles suficientes para derivar R_ref del perfil de riesgo.");
  return candidates[Math.floor(candidates.length / 2)];
}

/**
 * Postgres adapter: reads `risk_result` (codex-risk) joined with `property` and `household` (claude-backend).
 * Profile weights and cuts come from OFICIAL-1 (docs/sdd/09) until the Risk Engine exposes its own
 * (open request in BOARD.md); `checkConsistency` detects any drift.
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
    const methodId = process.env.RISK_METHOD_ID ?? "OFICIAL-1";

    let rows: Row[];
    try {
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
        throw new RiskUnavailableError("La tabla risk_result no existe: el Risk Engine aún no está desplegado.");
      }
      throw e;
    }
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
        people: r.people_count ?? num(d.people_count) ?? 0,
        childrenUnder5: num(d.children_under_5) ?? 0,
        olderAdults: num(d.older_adults) ?? 0,
        peopleWithDisability: num(d.people_with_disability) ?? 0,
        households: Number(h?.households ?? 0),
        householdsAcceptingNotifications: Number(h?.accepting ?? 0),
        watercourseDistanceM: num(d.watercourse_distance_m),
        vegetationDistanceM: num(d.vegetation_distance_m),
        slopePct: num(d.slope_pct),
        previousEvents: num(d.previous_events) ?? 0,
        occupancyType: text(d.occupancy_type),
        structuralCondition: text(d.structural_condition),
      };
    });

    const { w1, w2 } = OFICIAL_1_WEIGHTS;
    const profile: RiskProfile = { methodId, w1, w2, rRef: deriveRRef(properties, w1, w2), cuts: { ...OFICIAL_1_CUTS } };
    return { ingestionId, profile, properties, zoneNames };
  }
}
