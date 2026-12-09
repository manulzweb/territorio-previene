import { Inject, Injectable } from "@nestjs/common";
import type { Pool } from "pg";
import { PG_POOL } from "../db/db.module.js";
import type { TerritoryDataPort } from "./territory.ports.js";
import type { Geometry, PropertyRecord, ZoneFeatureRecord } from "./territory.types.js";

/**
 * Table/column names of the ingestion schema. `v1` follows NAMING.md §9 (English); `legacy` is the
 * `api/sql/001_ediciones.sql` still on develop. TODO(claude-backend migration): drop `legacy` once 001 is English.
 * Values are constants, never user input, so interpolating them into SQL is safe.
 */
export const INGESTION_SCHEMAS = {
  v1: {
    ingestion: "ingestion", status: "status", published: "published", zoneFeature: "zone_feature", property: "property",
    ingestionId: "ingestion_id", zoneId: "zone_id", propertyId: "property_id", neighborhood: "neighborhood",
    people: "people_count", data: "data", under5: "children_under_5", olderAdults: "older_adults", disability: "people_with_disability",
  },
  legacy: {
    ingestion: "ingesta", status: "estado", published: "publicada", zoneFeature: "zona_elemento", property: "inmueble",
    ingestionId: "ingesta_id", zoneId: "id_zona", propertyId: "id_inmueble", neighborhood: "barrio",
    people: "num_personas", data: "datos", under5: "menores_5", olderAdults: "adultos_mayores", disability: "personas_discapacidad",
  },
} as const;
type Schema = (typeof INGESTION_SCHEMAS)[keyof typeof INGESTION_SCHEMAS];

const toNumber = (v: unknown) => {
  const n = Number(v);
  return v === null || v === undefined || v === "" || !Number.isFinite(n) ? 0 : n;
};

function asGeometry(v: unknown): Geometry | null {
  if (!v || typeof v !== "object") return null;
  const g = v as { type?: unknown; coordinates?: unknown };
  return typeof g.type === "string" && Array.isArray(g.coordinates) ? { type: g.type, coordinates: g.coordinates } : null;
}

@Injectable()
export class PgTerritoryDataAdapter implements TerritoryDataPort {
  /** Once the English schema exists it stays (no going back), so that answer is cached; legacy is re-checked. */
  private v1Detected = false;

  constructor(@Inject(PG_POOL) private readonly pool: Pool) {}

  private async schema(): Promise<Schema> {
    if (!this.v1Detected) {
      const { rows } = await this.pool.query<{ v1: boolean }>("SELECT to_regclass('ingestion') IS NOT NULL AS v1");
      this.v1Detected = rows[0]?.v1 === true;
    }
    return this.v1Detected ? INGESTION_SCHEMAS.v1 : INGESTION_SCHEMAS.legacy;
  }

  async publishedIngestionId(): Promise<string | null> {
    const s = await this.schema();
    const { rows } = await this.pool.query<{ id: string }>(
      `SELECT id FROM ${s.ingestion} WHERE ${s.status} = $1 AND deleted_at IS NULL LIMIT 1`, [s.published],
    );
    return rows[0]?.id ?? null;
  }

  async zoneFeatures(ingestionId: string): Promise<ZoneFeatureRecord[]> {
    const s = await this.schema();
    const { rows } = await this.pool.query<{ zone_id: string | null; feature: { geometry?: unknown; properties?: unknown } }>(
      `SELECT ${s.zoneId} AS zone_id, feature FROM ${s.zoneFeature}
        WHERE ${s.ingestionId} = $1 AND deleted_at IS NULL ORDER BY id`,
      [ingestionId],
    );
    return rows.map((r) => ({
      zoneId: r.zone_id,
      geometry: asGeometry(r.feature?.geometry),
      properties: r.feature?.properties && typeof r.feature.properties === "object" ? (r.feature.properties as Record<string, unknown>) : {},
    }));
  }

  async properties(ingestionId: string): Promise<PropertyRecord[]> {
    const s = await this.schema();
    const { rows } = await this.pool.query<{
      property_id: string; zone_id: string | null; neighborhood: string | null; people: unknown;
      under5: unknown; older_adults: unknown; disability: unknown;
    }>(
      `SELECT ${s.propertyId} AS property_id, ${s.zoneId} AS zone_id, ${s.neighborhood} AS neighborhood, COALESCE(${s.people}, NULLIF(${s.data}->>'${s.people}', '')::numeric) AS people,
              COALESCE(NULLIF(${s.data}->>'${s.under5}', ''), ${s.data}->>'menores_5') AS under5, COALESCE(NULLIF(${s.data}->>'${s.olderAdults}', ''), ${s.data}->>'adultos_mayores') AS older_adults, COALESCE(NULLIF(${s.data}->>'${s.disability}', ''), ${s.data}->>'personas_discapacidad') AS disability
         FROM ${s.property} WHERE ${s.ingestionId} = $1 AND deleted_at IS NULL`,
      [ingestionId],
    );
    return rows.map((r) => ({
      propertyId: r.property_id,
      zoneId: r.zone_id,
      neighborhood: r.neighborhood && r.neighborhood.trim() !== "" ? r.neighborhood.trim() : null,
      people: toNumber(r.people),
      childrenUnder5: toNumber(r.under5),
      olderAdults: toNumber(r.older_adults),
      peopleWithDisability: toNumber(r.disability),
    }));
  }
}
