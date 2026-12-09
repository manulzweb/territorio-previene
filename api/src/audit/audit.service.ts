import { BadRequestException, Inject, Injectable, Logger } from "@nestjs/common";
import type { Pool, PoolClient } from "pg";
import { PG_POOL } from "../db/db.module.js";

export type AuditOutcome = "success" | "failure";

export interface AuditEntry {
  actorId: string;
  actorRole?: string | null;
  action: string;
  entityType?: string | null;
  entityId?: string | null;
  ingestionId?: string | null;
  outcome?: AuditOutcome;
  /** Never request bodies, passwords, phone numbers or free text written by users. */
  details?: Record<string, unknown>;
}

export interface AuditFilters {
  actorId?: string;
  action?: string;
  entityType?: string;
  entityId?: string;
  outcome?: AuditOutcome;
  from?: Date;
  to?: Date;
  /** Keyset cursor: return entries with id lower than this one. */
  before?: number;
  limit?: number;
}

export interface AuditLogItem {
  id: number;
  actorId: string;
  actorEmail: string | null;
  actorRole: string | null;
  action: string;
  entityType: string | null;
  entityId: string | null;
  ingestionId: string | null;
  outcome: AuditOutcome | null;
  details: Record<string, unknown> | null;
  createdAt: string;
}

export interface AuditLogPage {
  items: AuditLogItem[];
  nextCursor: number | null;
}

export const AUDIT_MAX_LIMIT = 200;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface Row {
  id: string;
  actor_id: string;
  actor_email: string | null;
  actor_role: string | null;
  action: string;
  entity_type: string | null;
  entity_id: string | null;
  ingestion_id: string | null;
  outcome: AuditOutcome | null;
  details: Record<string, unknown> | null;
  created_at: Date;
}

/** Parses the query string of `GET /audit-log` (and its CSV export). Throws 400 VALIDATION_ERROR. */
export function parseAuditFilters(q: Record<string, unknown>): AuditFilters {
  const text = (k: string, max = 120): string | undefined => {
    const v = q[k];
    if (v === undefined || v === "") return undefined;
    if (typeof v !== "string" || v.length > max) throw invalid(`${k} debe ser texto de máximo ${max} caracteres`);
    return v;
  };
  const date = (k: string): Date | undefined => {
    const v = text(k, 40);
    if (v === undefined) return undefined;
    const d = new Date(v);
    if (Number.isNaN(d.getTime())) throw invalid(`${k} debe ser una fecha ISO 8601`);
    return d;
  };
  const int = (k: string, min: number, max: number): number | undefined => {
    const v = text(k, 20);
    if (v === undefined) return undefined;
    const n = Number(v);
    if (!Number.isInteger(n) || n < min || n > max) throw invalid(`${k} debe ser un entero entre ${min} y ${max}`);
    return n;
  };
  const outcome = text("outcome", 10);
  if (outcome !== undefined && outcome !== "success" && outcome !== "failure") throw invalid("outcome debe ser success o failure");
  return {
    actorId: text("actorId"), action: text("action"), entityType: text("entityType", 60), entityId: text("entityId"),
    outcome, from: date("from"), to: date("to"),
    before: int("before", 1, Number.MAX_SAFE_INTEGER), limit: int("limit", 1, AUDIT_MAX_LIMIT),
  };
}

function invalid(message: string) {
  return new BadRequestException({ code: "VALIDATION_ERROR", message });
}

/**
 * Audit log of staff actions (admin, planner, field) over the append-only `audit_log` table.
 * Writes never throw to the caller: a failed audit write is logged and must not break the action itself,
 * except through `recordIn`, which runs inside the caller's transaction so both commit or neither does.
 */
@Injectable()
export class AuditService {
  private readonly log = new Logger(AuditService.name);

  constructor(@Inject(PG_POOL) private readonly pool: Pool) {}

  async record(entry: AuditEntry): Promise<void> {
    try {
      await this.recordIn(this.pool, entry);
    } catch (e) {
      this.log.error(`Audit write failed for ${entry.action}: ${(e as Error).message}`);
    }
  }

  async recordIn(client: Pool | PoolClient, entry: AuditEntry): Promise<void> {
    const ingestionId = entry.ingestionId && UUID.test(entry.ingestionId) ? entry.ingestionId : null;
    await client.query(
      `INSERT INTO audit_log (actor_id, actor_role, action, entity_type, entity_id, ingestion_id, outcome, details)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [entry.actorId, entry.actorRole ?? null, entry.action.slice(0, 120), entry.entityType ?? null,
        entry.entityId?.slice(0, 200) ?? null, ingestionId, entry.outcome ?? "success", entry.details ?? null],
    );
  }

  async list(filters: AuditFilters): Promise<AuditLogPage> {
    const limit = Math.min(filters.limit ?? 50, AUDIT_MAX_LIMIT);
    const where: string[] = [];
    const params: unknown[] = [];
    const add = (sql: string, value: unknown) => {
      params.push(value);
      where.push(sql.replace("?", `$${params.length}`));
    };
    if (filters.actorId) add("a.actor_id = ?", filters.actorId);
    // `action` filters by prefix so "ingestions." returns every ingestion action.
    if (filters.action) add("a.action LIKE ? ESCAPE '\\'", `${filters.action.replace(/[\\%_]/g, "\\$&")}%`);
    if (filters.entityType) add("a.entity_type = ?", filters.entityType);
    if (filters.entityId) add("a.entity_id = ?", filters.entityId);
    if (filters.outcome) add("a.outcome = ?", filters.outcome);
    if (filters.from) add("a.created_at >= ?", filters.from);
    if (filters.to) add("a.created_at < ?", filters.to);
    if (filters.before) add("a.id < ?", filters.before);
    params.push(limit + 1);
    const { rows } = await this.pool.query<Row>(
      `SELECT a.id, a.actor_id, u.email AS actor_email, coalesce(a.actor_role, u.role) AS actor_role, a.action,
              a.entity_type, a.entity_id, a.ingestion_id, a.outcome, a.details, a.created_at
         FROM audit_log a LEFT JOIN "user" u ON u.id = a.actor_id
        ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
        ORDER BY a.id DESC LIMIT $${params.length}`,
      params,
    );
    const page = rows.slice(0, limit);
    return {
      items: page.map(toItem),
      nextCursor: rows.length > limit ? Number(page[page.length - 1].id) : null,
    };
  }
}

function toItem(r: Row): AuditLogItem {
  return {
    id: Number(r.id), actorId: r.actor_id, actorEmail: r.actor_email, actorRole: r.actor_role, action: r.action,
    entityType: r.entity_type, entityId: r.entity_id, ingestionId: r.ingestion_id, outcome: r.outcome,
    details: r.details, createdAt: r.created_at.toISOString(),
  };
}

/** CSV cell, neutralizing spreadsheet formulas (AUDIT-2026-12-09 M-07). */
export function csvCell(v: unknown): string {
  let s = v === null || v === undefined ? "" : typeof v === "string" ? v : JSON.stringify(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function auditCsv(items: AuditLogItem[]): string {
  const head = ["id", "createdAt", "actorId", "actorEmail", "actorRole", "action", "entityType", "entityId", "ingestionId", "outcome", "details"];
  const lines = items.map((i) => [i.id, i.createdAt, i.actorId, i.actorEmail, i.actorRole, i.action, i.entityType,
    i.entityId, i.ingestionId, i.outcome, i.details].map(csvCell).join(","));
  return [head.join(","), ...lines].join("\n") + "\n";
}
