import { Controller, ForbiddenException, Get, Inject, Query } from "@nestjs/common";
import { AllowAnonymous, Roles, Session, type UserSession } from "@thallesp/nestjs-better-auth";
import { parse } from "csv-parse/sync";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { Pool } from "pg";
import { PG_POOL } from "../db/db.module.js";
import { parseTerritorialLevel, TerritoryService } from "./territory.service.js";
import type { PublicAggregates, ZoneCollection } from "./territory.types.js";

/**
 * Contract roles (`x-roles`): admin, planner, field. The legacy Spanish role values (`planificador`, `campo`)
 * stay accepted until claude-backend migrates `user.role` (NAMING.md §2). TODO(remove legacy roles after migration).
 */
const ZONE_ROLES = ["admin", "planner", "field", "planificador", "campo"];

@Controller("api")
export class TerritoryController {
  constructor(private readonly territory: TerritoryService, @Inject(PG_POOL) private readonly pool: Pool) {}

  @Get("layers/rain-stations")
  @Roles(ZONE_ROLES)
  rainStations() {
    return samplePoints("estaciones_lluvia.csv", (row) => ({ stationId: row.id_estacion, name: row.nombre,
      coveredZoneIds: row.zonas_cubiertas?.split(",").map((id) => id.trim()) ?? [] }));
  }

  @Get("layers/historical-events")
  @Roles(ZONE_ROLES)
  historicalEvents() {
    return samplePoints("eventos_historicos.csv", (row) => ({ eventId: row.id_evento, eventType: row.tipo_evento,
      date: row.fecha, zoneId: row.id_zona, neighborhood: row.barrio, rainMm24h: row.lluvia_mm_24h }));
  }

  @Get("visits")
  @Roles(["admin", "planner", "field"])
  async listVisits(@Session() session: UserSession) {
    const user = session.user as { role?: string; zoneId?: string | null };
    if (user.role === "field" && !user.zoneId) throw new ForbiddenException("La cuenta de campo no tiene zona asignada");
    const { rows } = await this.pool.query(`SELECT p.property_id AS id, p.property_id AS "propertyId",
       'pending' AS status, row_number() OVER (ORDER BY r.rank NULLS LAST,p.property_id)::int AS priority,
       'Construcción nueva sin visita registrada' AS reason, r.level, p.neighborhood,
       p.data->>'direccion_aprox' AS "approxAddress", p.longitude AS lon, p.latitude AS lat
       FROM property p JOIN ingestion e ON e.id=p.ingestion_id
       LEFT JOIN risk_result r ON r.ingestion_id=p.ingestion_id AND r.property_id=p.property_id
         AND r.method_id=$2 AND r.deleted_at IS NULL
       WHERE e.status='published' AND e.deleted_at IS NULL AND p.deleted_at IS NULL
         AND p.new_construction_unvisited AND ($1::text IS NULL OR p.zone_id=$1)
       ORDER BY priority`, [user.role === "field" ? user.zoneId : null, process.env.RISK_METHOD_ID ?? "OFICIAL-1"]);
    return rows;
  }

  /**
   * `listZones`. TODO(field zone scope): the session has no assigned `zoneId` yet (claude-backend,
   * `PUT /users/{userId}/zone`); until then `field` users see every zone, as the other read endpoints do.
   */
  @Get("zones")
  @Roles(ZONE_ROLES)
  listZones(): Promise<ZoneCollection> {
    return this.territory.listZones();
  }

  /** `getPublicAggregates`: anonymous, aggregates only (no property ids, households or coordinates). */
  @Get("public/aggregates")
  @AllowAnonymous()
  getPublicAggregates(@Query("territorialLevel") territorialLevel?: string): Promise<PublicAggregates> {
    return this.territory.publicAggregates(parseTerritorialLevel(territorialLevel));
  }
}

async function samplePoints(file: string, properties: (row: Record<string, string>) => object) {
  const csv = await readFile(join(process.cwd(), "data", file), "utf8");
  const rows = parse<Record<string, string>>(csv, { columns: true, bom: true, skip_empty_lines: true });
  const features = rows.flatMap((row) => {
    const lat = Number(row.latitud);
    const lon = Number(row.longitud);
    if (!row.latitud?.trim() || !row.longitud?.trim() || !Number.isFinite(lat) || !Number.isFinite(lon)
      || Math.abs(lat) > 90 || Math.abs(lon) > 180) return [];
    return [{ type: "Feature", geometry: { type: "Point", coordinates: [lon, lat] }, properties: properties(row) }];
  });
  return { type: "FeatureCollection", features, provenance: "synthetic_challenge" };
}
