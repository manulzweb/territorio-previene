import { Controller, Get, Query } from "@nestjs/common";
import { AllowAnonymous, Roles } from "@thallesp/nestjs-better-auth";
import { parse } from "csv-parse/sync";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { parseTerritorialLevel, TerritoryService } from "./territory.service.js";
import type { PublicAggregates, ZoneCollection } from "./territory.types.js";

/**
 * Contract roles (`x-roles`): admin, planner, field. The legacy Spanish role values (`planificador`, `campo`)
 * stay accepted until claude-backend migrates `user.role` (NAMING.md §2). TODO(remove legacy roles after migration).
 */
const ZONE_ROLES = ["admin", "planner", "field", "planificador", "campo"];

@Controller("api")
export class TerritoryController {
  constructor(private readonly territory: TerritoryService) {}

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
