import { Inject, Injectable, Logger, Optional } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import type { Pool, PoolClient } from "pg";
import { PG_POOL } from "../db/db.module.js";
import { RiskService, type IngestionRiskSummary } from "../risk/risk.service.js";
import { ingestionError } from "./ingestion.errors.js";
import { PipelineRunner, type PipelineFiles } from "./pipeline.runner.js";
import { discardedDuplicates, severeIssues, type QualityReport } from "./quality-report.js";
import { bool, hazardLevel, hazardType, num, translateZoneFeature, type GeoFeature } from "./source-mapping.js";

export type AppMode = "simulation" | "production";
export const appMode = (): AppMode => (process.env.APP_MODE === "production" ? "production" : "simulation");

export type IngestionStatus = "draft" | "in_review" | "published" | "replaced" | "rejected" | "failed";

/** Risk computation outcome attached to publish/restore responses (extra to the contract `Ingestion`). */
export type RiskOutcome =
  | { status: "computed"; summary: IngestionRiskSummary }
  | { status: "failed"; code: string; message: string };

/** Contract `Ingestion` plus `mode`, `severeIssues` and `error` (extras allowed by the contract). */
export interface Ingestion {
  id: string;
  status: IngestionStatus;
  createdBy: string;
  createdAt: string;
  publishedAt: string | null;
  rejectionReason: string | null;
  justification: string | null;
  error: string | null;
  report: QualityReport | null;
  mode: AppMode;
  severeIssues: string[];
  risk?: RiskOutcome;
}

interface IngestionRow {
  id: string; status: IngestionStatus; created_by: string; created_at: Date; published_at: Date | null;
  rejection_reason: string | null; justification: string | null; error: string | null; report: QualityReport | null;
}

const iso = (d: Date | null) => (d ? d.toISOString() : null);

function toIngestion(r: IngestionRow): Ingestion {
  return {
    id: r.id, status: r.status, createdBy: r.created_by, createdAt: r.created_at.toISOString(), publishedAt: iso(r.published_at),
    rejectionReason: r.rejection_reason, justification: r.justification, error: r.error, report: r.report,
    mode: appMode(), severeIssues: severeIssues(r.report),
  };
}

/** Flags of a property row that make it an "error record" for the admin (P-02), in NAMING.md §3 vocabulary. */
const RECORD_FLAGS = [
  ["coordinates_corrected", "coordinates_corrected"],
  ["neighborhood_normalized", "neighborhood_normalized"],
  ["is_imputed", "imputed_data"],
  ["new_construction_unvisited", "new_construction_unvisited"],
] as const;

export interface IngestionErrorRecord { id: string; table: "properties" | "households"; problem: string; fields?: Record<string, string> }

@Injectable()
export class IngestionsService {
  private readonly log = new Logger(IngestionsService.name);

  constructor(
    @Inject(PG_POOL) private readonly pool: Pool,
    private readonly runner: PipelineRunner,
    @Optional() private readonly risk?: RiskService,
  ) {}

  private async audit(c: Pool | PoolClient, actor: string, action: string, ingestionId: string | null, details?: unknown) {
    await c.query("INSERT INTO audit_log (actor_id, action, ingestion_id, details) VALUES ($1,$2,$3,$4)",
      [actor, action, ingestionId, details === undefined ? null : JSON.stringify(details)]);
  }

  async create(actor: string, files: PipelineFiles): Promise<Ingestion> {
    let zones: { type?: unknown; features?: unknown };
    try { zones = JSON.parse(files.zones.toString("utf8")) as typeof zones; } catch {
      throw ingestionError("VALIDATION_ERROR", "zonas_amenaza.geojson no es JSON válido");
    }
    if (zones?.type !== "FeatureCollection" || !Array.isArray(zones.features)) {
      throw ingestionError("VALIDATION_ERROR", "El archivo de zonas debe ser un GeoJSON FeatureCollection");
    }

    const id = randomUUID();
    let res;
    try {
      res = await this.runner.run(files);
    } catch (e) {
      await this.pool.query("INSERT INTO ingestion (id, status, created_by, error) VALUES ($1,'failed',$2,$3)",
        [id, actor, (e as Error).message.slice(0, 2000)]);
      await this.audit(this.pool, actor, "ingestion.failed", id);
      throw ingestionError("PIPELINE_FAILED", "El pipeline no pudo procesar los archivos. Revise columnas y formato.", { ingestionId: id });
    }

    const c = await this.pool.connect();
    try {
      await c.query("BEGIN");
      await c.query("INSERT INTO ingestion (id, status, created_by, report, files) VALUES ($1,'in_review',$2,$3,$4)", [
        id, actor, JSON.stringify(res.report),
        JSON.stringify({ properties: files.properties.length, households: files.households.length, zones: files.zones.length }),
      ]);
      for (const r of res.properties) {
        await c.query(
          `INSERT INTO property (ingestion_id, property_id, zone_id, hazard_type, hazard_level, neighborhood, locality, latitude, longitude,
             people_count, coordinates_corrected, neighborhood_normalized, is_imputed, new_construction, new_construction_unvisited, data)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)`,
          [id, r.id_inmueble, r.id_zona, hazardType(r.tipo_amenaza), hazardLevel(r.nivel_amenaza), r.barrio, r.localidad,
            num(r.latitud), num(r.longitud), num(r.num_personas), bool(r.coordenada_corregida), bool(r.barrio_normalizado),
            bool(r.dato_imputado), bool(r.construccion_nueva), bool(r.construccion_nueva_sin_visita), JSON.stringify(r)],
        );
      }
      for (const h of res.households) {
        await c.query(
          "INSERT INTO household (ingestion_id, household_id, property_id, people_count, accepts_notifications, data) VALUES ($1,$2,$3,$4,$5,$6)",
          [id, h.id_hogar, h.id_inmueble, num(h.num_personas), bool(h.acepta_notificaciones), JSON.stringify(h)]);
      }
      for (const raw of zones.features as GeoFeature[]) {
        const ft = translateZoneFeature(raw);
        await c.query("INSERT INTO zone_feature (ingestion_id, zone_id, geometry_type, feature) VALUES ($1,$2,$3,$4)",
          [id, (ft.properties?.zoneId as string | undefined) ?? null, ft.geometry?.type ?? null, JSON.stringify(ft)]);
      }
      await this.audit(c, actor, "ingestion.created", id, res.report.summary);
      await c.query("COMMIT");
    } catch (e) {
      await c.query("ROLLBACK");
      throw e;
    } finally {
      c.release();
    }
    return this.get(id);
  }

  async list(): Promise<Ingestion[]> {
    const { rows } = await this.pool.query<IngestionRow>(
      `SELECT id, status, created_by, created_at, published_at, rejection_reason, justification, error, report
         FROM ingestion WHERE deleted_at IS NULL ORDER BY created_at DESC`);
    return rows.map(toIngestion);
  }

  async get(id: string): Promise<Ingestion> {
    const { rows } = await this.pool.query<IngestionRow>(
      `SELECT id, status, created_by, created_at, published_at, rejection_reason, justification, error, report
         FROM ingestion WHERE id=$1 AND deleted_at IS NULL`, [id]);
    if (!rows[0]) throw ingestionError("NOT_FOUND", "Edición no encontrada", { ingestionId: id });
    return toIngestion(rows[0]);
  }

  /** Error records (P-02): the admin sees only these and their minimal fields. Households are never detailed. */
  async errors(id: string): Promise<{ records: IngestionErrorRecord[]; total: number }> {
    const ing = await this.get(id);
    const { rows } = await this.pool.query<{
      property_id: string; zone_id: string | null; neighborhood: string | null; coordinates_corrected: boolean;
      neighborhood_normalized: boolean; is_imputed: boolean; new_construction_unvisited: boolean;
    }>(
      `SELECT property_id, zone_id, neighborhood, coordinates_corrected, neighborhood_normalized, is_imputed, new_construction_unvisited
         FROM property WHERE ingestion_id=$1 AND deleted_at IS NULL
          AND (coordinates_corrected OR neighborhood_normalized OR is_imputed OR new_construction_unvisited)
        ORDER BY property_id LIMIT 2000`, [id]);
    const records: IngestionErrorRecord[] = discardedDuplicates(ing.report)
      .map((pid) => ({ id: pid, table: "properties" as const, problem: "duplicate_discarded" }));
    for (const r of rows) {
      const fields: Record<string, string> = {};
      if (r.zone_id) fields.zoneId = r.zone_id;
      if (r.neighborhood) fields.neighborhood = r.neighborhood;
      for (const [column, problem] of RECORD_FLAGS) {
        if (r[column]) records.push({ id: r.property_id, table: "properties", problem, fields });
      }
    }
    return { records, total: records.length };
  }

  async publish(id: string, actor: string, confirm: boolean, justification?: string): Promise<Ingestion> {
    if (confirm !== true) {
      throw ingestionError("VALIDATION_ERROR", "Debe confirmar el reemplazo de los datos existentes (confirm=true)");
    }
    const ing = await this.get(id);
    if (ing.status !== "in_review") {
      throw ingestionError("CONFLICT", `Solo se publica una edición en revisión (estado actual: ${ing.status})`, { status: ing.status });
    }
    const severe = ing.severeIssues;
    if (appMode() === "production" && severe.length && !justification?.trim()) {
      throw ingestionError("JUSTIFICATION_REQUIRED", "En producción, los problemas graves exigen una justificación",
        { ingestionId: id, severeIssues: severe });
    }
    await this.swapPublished(id, actor, "ingestion.published", (c) =>
      c.query("UPDATE ingestion SET status='published', published_at=now(), justification=$2 WHERE id=$1", [id, justification ?? null]),
      { mode: appMode(), severeIssues: severe, justification: justification ?? null });
    return { ...(await this.get(id)), risk: await this.computeRisk(id, actor) };
  }

  async reject(id: string, actor: string, reason: string): Promise<Ingestion> {
    if (!reason?.trim()) throw ingestionError("VALIDATION_ERROR", "El motivo es obligatorio");
    const ing = await this.get(id);
    if (ing.status !== "in_review") {
      throw ingestionError("CONFLICT", `Solo se rechaza una edición en revisión (estado actual: ${ing.status})`, { status: ing.status });
    }
    await this.pool.query("UPDATE ingestion SET status='rejected', rejection_reason=$2 WHERE id=$1", [id, reason]);
    await this.audit(this.pool, actor, "ingestion.rejected", id, { reason });
    return this.get(id);
  }

  /** Goes back to a previous (replaced) edition: the current one becomes replaced. */
  async restore(id: string, actor: string): Promise<Ingestion> {
    const ing = await this.get(id);
    if (ing.status !== "replaced") throw ingestionError("CONFLICT", "Solo se restaura una edición reemplazada", { status: ing.status });
    await this.swapPublished(id, actor, "ingestion.restored", (c) =>
      c.query("UPDATE ingestion SET status='published', published_at=now() WHERE id=$1", [id]), {});
    return { ...(await this.get(id)), risk: await this.computeRisk(id, actor) };
  }

  /** In one transaction: current published -> replaced, then `promote` the given edition, with its audit entry. */
  private async swapPublished(id: string, actor: string, action: string, promote: (c: PoolClient) => Promise<unknown>, details: object) {
    const c = await this.pool.connect();
    try {
      await c.query("BEGIN");
      const prev = await c.query<{ id: string }>("UPDATE ingestion SET status='replaced' WHERE status='published' AND deleted_at IS NULL RETURNING id");
      await promote(c);
      await this.audit(c, actor, action, id, { replaces: prev.rows[0]?.id ?? null, ...details });
      await c.query("COMMIT");
    } catch (e) {
      await c.query("ROLLBACK");
      throw e;
    } finally {
      c.release();
    }
  }

  /**
   * Publish hook (after COMMIT): computes and stores the edition risk (RiskService.computeIngestion, idempotent).
   * Publishing never fails because of risk: on error the edition stays published, the risk routes answer
   * 503 RISK_UNAVAILABLE, the failure is audited and returned in `risk` so the UI can warn and retry (restore/publish again).
   */
  private async computeRisk(id: string, actor: string): Promise<RiskOutcome> {
    if (!this.risk) return { status: "failed", code: "RISK_UNAVAILABLE", message: "Motor de riesgo no disponible" };
    try {
      const summary = await this.risk.computeIngestion(id);
      await this.audit(this.pool, actor, "risk.computed", id, summary);
      return { status: "computed", summary };
    } catch (e) {
      const body = (e as { getResponse?: () => unknown }).getResponse?.() as { code?: string; message?: string } | undefined;
      const code = body?.code ?? "RISK_UNAVAILABLE";
      const message = body?.message ?? (e as Error).message;
      this.log.error(`Risk computation failed for ingestion ${id}: ${message}`);
      await this.audit(this.pool, actor, "risk.failed", id, { code, message: message.slice(0, 2000) }).catch(() => undefined);
      return { status: "failed", code, message: "La edición quedó publicada, pero el cálculo de riesgo falló. Reintente o revise los datos." };
    }
  }

  /** Admin KPIs (V13, contract `AdminKpis` plus `mode` and `platform`). */
  async kpis() {
    const current = await this.pool.query<{ id: string; status: IngestionStatus; created_at: Date; published_at: Date; report: QualityReport | null }>(
      "SELECT id, status, created_at, published_at, report FROM ingestion WHERE status='published' AND deleted_at IS NULL");
    const pending = await this.pool.query<{ id: string; status: IngestionStatus; created_at: Date }>(
      "SELECT id, status, created_at FROM ingestion WHERE status='in_review' AND deleted_at IS NULL ORDER BY created_at DESC LIMIT 1");
    const users = await this.pool.query<{ role: string; n: number }>(
      `SELECT coalesce(role,'none') AS role, count(*)::int AS n FROM "user" WHERE coalesce(banned,false)=false GROUP BY 1`);
    const audit = await this.pool.query<{ actor_id: string; action: string; ingestion_id: string | null; created_at: Date }>(
      "SELECT actor_id, action, ingestion_id, created_at FROM audit_log ORDER BY id DESC LIMIT 10");
    const v = current.rows[0];
    let imputedPct: number | null = null;
    let propertiesByLevel: Record<string, number> | null = null;
    let methodId: string | null = null;
    if (v) {
      const q = await this.pool.query<{ n: number }>(
        "SELECT count(*)::int AS n FROM property WHERE ingestion_id=$1 AND is_imputed AND deleted_at IS NULL", [v.id]);
      imputedPct = Math.round((q.rows[0].n / (v.report?.summary?.propertiesValid || 1)) * 1000) / 10;
      try {
        const lv = await this.pool.query<{ method_id: string; level: string; n: number }>(
          `SELECT method_id, level, count(*)::int AS n FROM risk_result WHERE ingestion_id=$1 AND deleted_at IS NULL GROUP BY 1, 2`, [v.id]);
        if (lv.rows.length) {
          methodId = lv.rows[0].method_id;
          propertiesByLevel = { low: 0, medium: 0, high: 0, critical: 0 };
          for (const r of lv.rows) if (r.method_id === methodId) propertiesByLevel[r.level] = r.n;
        }
      } catch (e) {
        if ((e as { code?: string }).code !== "42P01") throw e; // risk_result not migrated yet
      }
    }
    const p = pending.rows[0];
    return {
      mode: appMode(),
      quality: v?.report ?? null,
      edition: v ? { id: v.id, status: v.status, lastUploadAt: v.created_at.toISOString(), publishedAt: v.published_at.toISOString(), methodId } : null,
      pending: p ? { id: p.id, status: p.status, createdAt: p.created_at.toISOString() } : null,
      propertiesByLevel,
      imputedPct,
      platform: {
        activeUsersByRole: Object.fromEntries(users.rows.map((r) => [r.role, r.n])),
        recentAudit: audit.rows.map((r) => ({ actorId: r.actor_id, action: r.action, ingestionId: r.ingestion_id, createdAt: r.created_at.toISOString() })),
      },
    };
  }
}
