import { Controller, Get, Inject } from "@nestjs/common";
import { Roles } from "@thallesp/nestjs-better-auth";
import { parse } from "csv-parse/sync";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { Pool } from "pg";
import { PG_POOL } from "../db/db.module.js";
import { resumirLluvia, type Estacion, type Medicion, type ZonaLluvia } from "./lluvia.js";

@Roles(["admin", "planificador"])
@Controller("api/alertas")
export class AlertasController {
  constructor(@Inject(PG_POOL) private readonly pool: Pool) {}

  @Get()
  async alertas() {
    const [estaciones, lluvia, { rows: zonas }] = await Promise.all([
      readFile(join(process.cwd(), "data", "estaciones_lluvia.csv"), "utf8"),
      readFile(join(process.cwd(), "data", "lluvia_horaria_sep2026.csv"), "utf8"),
      this.pool.query<ZonaLluvia>(`SELECT DISTINCT z.id_zona,
          z.feature #>> '{properties,nombre_zona}' AS nombre_zona,
          (z.feature #>> '{properties,umbral_lluvia_mm_h}')::double precision AS umbral_mm_h
        FROM zona_elemento z JOIN ingesta e ON e.id=z.ingesta_id
        WHERE e.estado='publicada' AND e.deleted_at IS NULL AND z.deleted_at IS NULL
          AND z.id_zona IS NOT NULL AND z.feature #>> '{properties,elemento}' = 'zona'
          AND jsonb_typeof(z.feature #> '{properties,umbral_lluvia_mm_h}') = 'number'`),
    ]);
    const opciones = { columns: true as const, bom: true, skip_empty_lines: true };
    const mediciones = parse<Omit<Medicion, "lluvia_mm"> & { lluvia_mm: string }>(lluvia, opciones)
      .map((fila) => ({ ...fila, lluvia_mm: Number(fila.lluvia_mm) }));
    return resumirLluvia(zonas, parse<Estacion>(estaciones, opciones), mediciones);
  }
}
