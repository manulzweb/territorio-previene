import { Inject, Injectable, NotFoundException } from "@nestjs/common";
import type { Pool } from "pg";
import { AiService } from "../ai/ai.service.js";
import { PG_POOL } from "../db/db.module.js";
import { PlanService } from "../plan/plan.service.js";
import { buildZoneReportModel, type FieldVisitCounts, type ZoneReportModel } from "./zone-report.model.js";
import { renderAllZonesReport, renderZoneReport, type ZoneAiSummary } from "./zone-report.pdf.js";

@Injectable()
export class ReportsService {
  constructor(private readonly plan: PlanService, @Inject(PG_POOL) private readonly pool: Pool, private readonly ai: AiService) {}

  /** Done visits and pending candidates per zone; null if the visits table is not migrated yet. */
  private async visitCounts(ingestionId: string): Promise<Map<string, FieldVisitCounts> | null> {
    try {
      const { rows } = await this.pool.query<{ zone_id: string; done: number; pending: number }>(
        `SELECT p.zone_id,
                count(*) FILTER (WHERE v.visited)::int AS done,
                count(*) FILTER (WHERE NOT v.visited AND (r.level='critical' OR p.new_construction_unvisited
                  OR (p.is_imputed AND r.level='high')))::int AS pending
           FROM property p
           LEFT JOIN risk_result r ON r.ingestion_id=p.ingestion_id AND r.property_id=p.property_id
            AND r.method_id=$2 AND r.deleted_at IS NULL
           CROSS JOIN LATERAL (SELECT EXISTS (SELECT 1 FROM field_visit f WHERE f.ingestion_id=p.ingestion_id
             AND f.property_id=p.property_id AND f.deleted_at IS NULL) AS visited) v
          WHERE p.ingestion_id=$1 AND p.deleted_at IS NULL GROUP BY p.zone_id`,
        [ingestionId, process.env.RISK_METHOD_ID ?? "OFICIAL-1"]);
      return new Map(rows.map((r) => [r.zone_id, { done: r.done, pending: r.pending }]));
    } catch (e) {
      if ((e as { code?: string }).code === "42P01") return null;
      throw e;
    }
  }

  async zoneModels(zoneId?: string): Promise<ZoneReportModel[]> {
    const full = await this.plan.plan();
    const zones = zoneId ? full.zones.filter((z) => z.zoneId === zoneId) : full.zones;
    if (zoneId && !zones.length) {
      throw new NotFoundException({ code: "NOT_FOUND", message: `La zona ${zoneId} no existe en la edición vigente.` });
    }
    const visits = await this.visitCounts(full.ingestionId);
    const now = new Date();
    const models: ZoneReportModel[] = [];
    for (const z of zones) {
      const zonePlan = await this.plan.plan({ zoneIds: [z.zoneId] });
      models.push(buildZoneReportModel(zonePlan, full.zones.length, visits ? visits.get(z.zoneId) ?? { done: 0, pending: 0 } : null, now));
    }
    return models.sort((a, b) => a.zone.priority - b.zone.priority);
  }

  /**
   * `withAi` adds a plain-language summary written by the local QVAC model. It is best effort: if QVAC is not
   * configured or does not answer, the report is produced without it (the PDF never depends on the model).
   */
  async zonePdf(zoneId: string, withAi = false): Promise<Buffer> {
    const [m] = await this.zoneModels(zoneId);
    let aiSummary: ZoneAiSummary | undefined;
    if (withAi && this.ai.status().configured) {
      try {
        const a = await this.ai.brief(zoneId, "explain");
        aiSummary = { text: a.text, model: a.model };
      } catch { /* report without the summary */ }
    }
    return renderZoneReport(m, { aiSummary });
  }

  async allZonesPdf(): Promise<Buffer> {
    return renderAllZonesReport(await this.zoneModels());
  }
}
