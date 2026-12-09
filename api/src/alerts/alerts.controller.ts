import { BonusHttpErrorsFilter } from "./bonus-http-errors.filter.js";
import { Controller, Get, Inject, UseFilters } from "@nestjs/common";
import { Roles } from "@thallesp/nestjs-better-auth";
import { parse } from "csv-parse/sync";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { Pool } from "pg";
import { PG_POOL } from "../db/db.module.js";
import { summarizeRain, type Station, type Measurement, type RainZone } from "./rain.js";

@Roles(["admin", "planner"])
@UseFilters(BonusHttpErrorsFilter)
@Controller("api/alerts")
export class AlertsController {
  constructor(@Inject(PG_POOL) private readonly pool: Pool) {}

  @Get()
  async alerts() {
    const [stations, rainCsv, { rows: zones }] = await Promise.all([
      readFile(join(process.cwd(), "data", "estaciones_lluvia.csv"), "utf8"),
      readFile(join(process.cwd(), "data", "lluvia_horaria_sep2026.csv"), "utf8"),
      this.pool.query<RainZone>(`SELECT DISTINCT z.zone_id AS "zoneId",
          z.feature #>> '{properties,zoneName}' AS "zoneName",
          (z.feature #>> '{properties,rainThresholdMmH}')::double precision AS "thresholdMmH"
        FROM zone_feature z JOIN ingestion e ON e.id=z.ingestion_id
        WHERE e.status='published' AND e.deleted_at IS NULL AND z.deleted_at IS NULL
          AND z.zone_id IS NOT NULL AND z.feature #>> '{properties,element}' = 'zone'
          AND jsonb_typeof(z.feature #> '{properties,rainThresholdMmH}') = 'number'`),
    ]);
    // The CSV files are challenge input data: their source column names are read as they are (NAMING.md §8).
    const options = { columns: true as const, bom: true, skip_empty_lines: true };
    const measurements = parse<{ id_estacion: string; fecha_hora: string; lluvia_mm: string }>(rainCsv, options)
      .map((row): Measurement => ({ stationId: row.id_estacion, measuredAt: row.fecha_hora, rainMm: Number(row.lluvia_mm) }));
    return summarizeRain(zones, parse<{ id_estacion: string; zonas_cubiertas: string }>(stations, options)
      .map((row): Station => ({ stationId: row.id_estacion, coveredZoneIds: row.zonas_cubiertas })), measurements);
  }
}
