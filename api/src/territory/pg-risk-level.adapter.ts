import { Inject, Injectable, Logger } from "@nestjs/common";
import type { Pool } from "pg";
import { PG_POOL } from "../db/db.module.js";
import type { RiskLevelPort } from "./territory.ports.js";
import { RISK_LEVELS, type RiskLevel } from "./territory.types.js";

/**
 * Every `risk_result` name this module assumes, in ONE place (NAMING.md §9; table created by codex-risk in
 * `api/sql/002_risk.sql`). Align here at merge time if the migration differs.
 */
export const RISK_RESULT = {
  table: "risk_result",
  ingestionId: "ingestion_id",
  methodId: "method_id",
  propertyId: "property_id",
  level: "level",
  deletedAt: "deleted_at",
} as const;

/** Accepts the English enum (contract) and the legacy Spanish values while codex-risk migrates. */
const LEVEL_ALIASES: Record<string, RiskLevel> = {
  ...Object.fromEntries(RISK_LEVELS.map((l) => [l, l])),
  bajo: "low", medio: "medium", alto: "high", critico: "critical",
};

const UNDEFINED_TABLE = "42P01";

/** Level per property, or null when there are no rows. An unknown level is a schema mismatch: it throws. */
export function toLevelMap(rows: ReadonlyArray<{ property_id: string; level: string }>): Map<string, RiskLevel> | null {
  const out = new Map<string, RiskLevel>();
  for (const r of rows) {
    const level = LEVEL_ALIASES[r.level];
    if (!level) throw new Error(`Unknown level "${r.level}" in ${RISK_RESULT.table} for ${r.property_id}`);
    out.set(r.property_id, level);
  }
  return out.size > 0 ? out : null;
}

@Injectable()
export class PgRiskLevelAdapter implements RiskLevelPort {
  private readonly logger = new Logger(PgRiskLevelAdapter.name);

  constructor(@Inject(PG_POOL) private readonly pool: Pool) {}

  async levels(ingestionId: string): Promise<ReadonlyMap<string, RiskLevel> | null> {
    const t = RISK_RESULT;
    const methodId = process.env.RISK_METHOD_ID ?? "OFICIAL-1";
    try {
      const { rows } = await this.pool.query<{ property_id: string; level: string }>(
        `SELECT ${t.propertyId} AS property_id, ${t.level} AS level FROM ${t.table}
          WHERE ${t.ingestionId} = $1 AND ${t.methodId} = $2 AND ${t.deletedAt} IS NULL`,
        [ingestionId, methodId],
      );
      return toLevelMap(rows);
    } catch (e) {
      // Only a missing table means "not computed yet"; a missing column is a schema mismatch and must fail loudly.
      if ((e as { code?: string }).code === UNDEFINED_TABLE) {
        this.logger.warn(`${t.table} does not exist; risk treated as unavailable`);
        return null;
      }
      throw e;
    }
  }
}
