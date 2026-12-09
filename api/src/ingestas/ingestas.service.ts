import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException, UnprocessableEntityException } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import type { Pool, PoolClient } from "pg";
import { PG_POOL } from "../db/db.module.js";
import { PipelineRunner } from "./pipeline.runner.js";

const bool = (v: string | undefined) => v === "True" || v === "true";
const num = (v: string | undefined) => (v === undefined || v === "" ? null : Number(v));
export const appMode = () => (process.env.APP_MODE === "production" ? "production" : "simulation");

/** Problemas graves que en producción exigen justificación al publicar (D-031). Nunca bloquean. */
export function problemasGraves(reporte: any): string[] {
  const r = reporte?.resumen ?? {};
  const paso7 = (reporte?.pasos ?? []).find((p: any) => p.paso === 7) ?? {};
  const out: string[] = [];
  const validos = r.inmuebles_validos || 1;
  const imputados = (reporte?.pasos ?? []).find((p: any) => p.paso === 5)?.inmuebles_con_dato_imputado ?? 0;
  if (imputados / validos > 0.1) out.push(`Más del 10 % de inmuebles con dato imputado (${imputados} de ${validos})`);
  if ((paso7.inmuebles_sin_zona_valida ?? []).length) out.push(`${paso7.inmuebles_sin_zona_valida.length} inmuebles con zona inexistente`);
  if ((paso7.inmuebles_personas_inconsistentes ?? []).length) out.push(`${paso7.inmuebles_personas_inconsistentes.length} inmuebles con personas inconsistentes con sus hogares`);
  const sinResolver = (reporte?.pasos ?? []).find((p: any) => p.paso === 3)?.sin_resolver ?? [];
  if (sinResolver.length) out.push(`${sinResolver.length} coordenadas fuera de rango sin resolver`);
  return out;
}

@Injectable()
export class IngestasService {
  constructor(@Inject(PG_POOL) private readonly pool: Pool, private readonly runner: PipelineRunner) {}

  private async audit(c: Pool | PoolClient, actor: string, accion: string, ingestaId: string | null, detalle?: unknown) {
    await c.query("INSERT INTO auditoria (actor_id, accion, ingesta_id, detalle) VALUES ($1,$2,$3,$4)", [actor, accion, ingestaId, detalle ? JSON.stringify(detalle) : null]);
  }

  async crear(actor: string, f: { inmuebles: Buffer; hogares: Buffer; zonas: Buffer }) {
    let zonasJson: any;
    try { zonasJson = JSON.parse(f.zonas.toString("utf8")); } catch { throw new BadRequestException("zonas_amenaza.geojson no es JSON válido"); }
    if (zonasJson?.type !== "FeatureCollection" || !Array.isArray(zonasJson.features)) throw new BadRequestException("zonas debe ser un GeoJSON FeatureCollection");

    const id = randomUUID();
    let res;
    try {
      res = await this.runner.ejecutar(f);
    } catch (e) {
      await this.pool.query("INSERT INTO ingesta (id, estado, creada_por, error) VALUES ($1,'fallida',$2,$3)", [id, actor, (e as Error).message.slice(0, 2000)]);
      await this.audit(this.pool, actor, "ingesta.fallida", id);
      throw new UnprocessableEntityException({ codigo: "PIPELINE_FALLO", mensaje: "El pipeline no pudo procesar los archivos. Revise columnas y formato.", ingestaId: id });
    }

    const c = await this.pool.connect();
    try {
      await c.query("BEGIN");
      await c.query("INSERT INTO ingesta (id, estado, creada_por, reporte, archivos) VALUES ($1,'en_revision',$2,$3,$4)", [
        id, actor, JSON.stringify(res.reporte), JSON.stringify({ inmuebles: f.inmuebles.length, hogares: f.hogares.length, zonas: f.zonas.length }),
      ]);
      for (const r of res.inmuebles) {
        await c.query(
          `INSERT INTO inmueble (ingesta_id,id_inmueble,id_zona,tipo_amenaza,nivel_amenaza,barrio,localidad,latitud,longitud,num_personas,
             coordenada_corregida,barrio_normalizado,dato_imputado,construccion_nueva,construccion_nueva_sin_visita,datos)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)`,
          [id, r.id_inmueble, r.id_zona, r.tipo_amenaza, r.nivel_amenaza, r.barrio, r.localidad, num(r.latitud), num(r.longitud), num(r.num_personas),
            bool(r.coordenada_corregida), bool(r.barrio_normalizado), bool(r.dato_imputado), bool(r.construccion_nueva), bool(r.construccion_nueva_sin_visita), JSON.stringify(r)],
        );
      }
      for (const h of res.hogares) {
        await c.query("INSERT INTO hogar (ingesta_id,id_hogar,id_inmueble,num_personas,acepta_notificaciones,datos) VALUES ($1,$2,$3,$4,$5,$6)",
          [id, h.id_hogar, h.id_inmueble, num(h.num_personas), bool(h.acepta_notificaciones), JSON.stringify(h)]);
      }
      for (const ft of zonasJson.features) {
        await c.query("INSERT INTO zona_elemento (ingesta_id,id_zona,geometria_tipo,feature) VALUES ($1,$2,$3,$4)", [id, ft.properties?.id_zona ?? null, ft.geometry?.type ?? null, JSON.stringify(ft)]);
      }
      await this.audit(c, actor, "ingesta.creada", id, res.reporte.resumen);
      await c.query("COMMIT");
    } catch (e) {
      await c.query("ROLLBACK");
      throw e;
    } finally {
      c.release();
    }
    return this.obtener(id);
  }

  async listar() {
    const { rows } = await this.pool.query("SELECT id, estado, creada_por, creada_en, publicada_en, reporte->'resumen' AS resumen FROM ingesta WHERE deleted_at IS NULL ORDER BY creada_en DESC");
    return rows;
  }

  async obtener(id: string) {
    const { rows } = await this.pool.query("SELECT id, estado, creada_por, creada_en, publicada_en, motivo_rechazo, justificacion, error, reporte FROM ingesta WHERE id=$1 AND deleted_at IS NULL", [id]);
    if (!rows[0]) throw new NotFoundException("Ingesta no encontrada");
    return { ...rows[0], modo: appMode(), problemasGraves: problemasGraves(rows[0].reporte) };
  }

  /** Registros con error (admin ve solo estos y sus campos mínimos, P-02). Los hogares nunca se detallan. */
  async errores(id: string) {
    const ing = await this.obtener(id);
    const { rows } = await this.pool.query(
      `SELECT id_inmueble, id_zona, barrio, coordenada_corregida, barrio_normalizado, dato_imputado, construccion_nueva_sin_visita
         FROM inmueble WHERE ingesta_id=$1 AND deleted_at IS NULL
          AND (coordenada_corregida OR barrio_normalizado OR dato_imputado OR construccion_nueva_sin_visita)
        ORDER BY id_inmueble LIMIT 2000`, [id]);
    const duplicados = ((ing.reporte?.pasos ?? []).find((p: any) => p.paso === 2)?.ids ?? []) as string[];
    return { duplicadosDescartados: duplicados, inmuebles: rows, total: rows.length };
  }

  async publicar(id: string, actor: string, confirmar: boolean, justificacion?: string) {
    if (confirmar !== true) throw new BadRequestException("Debe confirmar el reemplazo de los datos existentes (confirmar=true)");
    const ing = await this.obtener(id);
    if (ing.estado !== "en_revision") throw new ConflictException(`Solo se publica una edición en revisión (estado actual: ${ing.estado})`);
    const graves = ing.problemasGraves as string[];
    if (appMode() === "production" && graves.length && !justificacion?.trim()) {
      throw new UnprocessableEntityException({ codigo: "JUSTIFICACION_REQUERIDA", mensaje: "En producción, los problemas graves exigen una justificación", problemasGraves: graves });
    }
    const c = await this.pool.connect();
    try {
      await c.query("BEGIN");
      const prev = await c.query("UPDATE ingesta SET estado='reemplazada' WHERE estado='publicada' AND deleted_at IS NULL RETURNING id");
      await c.query("UPDATE ingesta SET estado='publicada', publicada_en=now(), justificacion=$2 WHERE id=$1", [id, justificacion ?? null]);
      await this.audit(c, actor, "ingesta.publicada", id, { reemplaza: prev.rows[0]?.id ?? null, modo: appMode(), problemasGraves: graves, justificacion: justificacion ?? null });
      await c.query("COMMIT");
    } catch (e) { await c.query("ROLLBACK"); throw e; } finally { c.release(); }
    return this.obtener(id);
  }

  async rechazar(id: string, actor: string, motivo: string) {
    if (!motivo?.trim()) throw new BadRequestException("El motivo es obligatorio");
    const ing = await this.obtener(id);
    if (ing.estado !== "en_revision") throw new ConflictException(`Solo se rechaza una edición en revisión (estado actual: ${ing.estado})`);
    await this.pool.query("UPDATE ingesta SET estado='rechazada', motivo_rechazo=$2 WHERE id=$1", [id, motivo]);
    await this.audit(this.pool, actor, "ingesta.rechazada", id, { motivo });
    return this.obtener(id);
  }

  /** Vuelve a una edición anterior (reemplazada): la vigente pasa a reemplazada. */
  async restaurar(id: string, actor: string) {
    const ing = await this.obtener(id);
    if (ing.estado !== "reemplazada") throw new ConflictException("Solo se restaura una edición reemplazada");
    const c = await this.pool.connect();
    try {
      await c.query("BEGIN");
      const prev = await c.query("UPDATE ingesta SET estado='reemplazada' WHERE estado='publicada' AND deleted_at IS NULL RETURNING id");
      await c.query("UPDATE ingesta SET estado='publicada', publicada_en=now() WHERE id=$1", [id]);
      await this.audit(c, actor, "ingesta.restaurada", id, { reemplaza: prev.rows[0]?.id ?? null });
      await c.query("COMMIT");
    } catch (e) { await c.query("ROLLBACK"); throw e; } finally { c.release(); }
    return this.obtener(id);
  }

  /** KPIs del admin (V13). Riesgo y plan se completarán con T04/T06. */
  async kpis() {
    const vigente = await this.pool.query("SELECT id, creada_en, publicada_en, reporte->'resumen' AS resumen FROM ingesta WHERE estado='publicada' AND deleted_at IS NULL");
    const pend = await this.pool.query("SELECT count(*)::int AS n FROM ingesta WHERE estado='en_revision' AND deleted_at IS NULL");
    const usuarios = await this.pool.query(`SELECT coalesce(role,'sin_rol') AS rol, count(*)::int AS n FROM "user" WHERE coalesce(banned,false)=false GROUP BY 1`);
    const aud = await this.pool.query("SELECT actor_id, accion, ingesta_id, creado_en FROM auditoria ORDER BY id DESC LIMIT 10");
    const v = vigente.rows[0];
    let imputados = null as number | null;
    if (v) {
      const q = await this.pool.query("SELECT count(*)::int AS n FROM inmueble WHERE ingesta_id=$1 AND dato_imputado", [v.id]);
      imputados = q.rows[0].n;
    }
    return {
      modo: appMode(),
      calidad: v ? { ...v.resumen, inmuebles_con_dato_imputado: imputados, porcentaje_imputados: Math.round(((imputados ?? 0) / (v.resumen.inmuebles_validos || 1)) * 1000) / 10 } : null,
      riesgo: null,
      operacion: { edicionVigente: v ? { id: v.id, publicadaEn: v.publicada_en } : null, edicionesEnRevision: pend.rows[0].n },
      plataforma: { usuariosActivosPorRol: Object.fromEntries(usuarios.rows.map((r) => [r.rol, r.n])), auditoriaReciente: aud.rows },
    };
  }
}
