import { ForbiddenException, Inject, Injectable, NotFoundException } from "@nestjs/common";
import type { Pool } from "pg";
import { auth } from "../auth/auth.js";
import { PG_POOL } from "../db/db.module.js";

/** A session as the API exposes it. The session token is never returned. */
export interface SessionView {
  id: string;
  createdAt: string;
  updatedAt: string;
  expiresAt: string;
  ipAddress: string | null;
  userAgent: string | null;
}

export interface AdminSessionView extends SessionView {
  user: { id: string; email: string; name: string | null; role: string | null };
}

interface SessionRecord {
  id: string;
  token?: string;
  userId?: string;
  createdAt: Date | string;
  updatedAt: Date | string;
  expiresAt: Date | string;
  ipAddress?: string | null;
  userAgent?: string | null;
}

const iso = (d: Date | string) => new Date(d).toISOString();

export function toSessionView(s: SessionRecord): SessionView {
  return {
    id: s.id, createdAt: iso(s.createdAt), updatedAt: iso(s.updatedAt), expiresAt: iso(s.expiresAt),
    ipAddress: s.ipAddress ?? null, userAgent: s.userAgent ?? null,
  };
}

/**
 * Active sessions on top of Better Auth (Redis secondary storage + PostgreSQL `session` rows, see auth.ts).
 * Revocation goes through Better Auth's internal adapter, so the Redis entries and the database rows are removed
 * together. A revoked session stops working at once server-side; a browser that still holds the 5-minute cookie
 * cache (`session_data`) keeps working until it expires (trade-off in docs/security/AUDIT-2026-12-09.md §4).
 */
@Injectable()
export class SessionsService {
  constructor(@Inject(PG_POOL) private readonly pool: Pool) {}

  async listOwn(userId: string, currentSessionId: string): Promise<Array<SessionView & { current: boolean }>> {
    const ctx = await auth.$context;
    const sessions = (await ctx.internalAdapter.listSessions(userId)) as SessionRecord[];
    return sessions
      .filter((s) => new Date(s.expiresAt).getTime() > Date.now())
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
      .map((s) => ({ ...toSessionView(s), current: s.id === currentSessionId }));
  }

  /** "Log out of all devices": every session of the user, the current one included. */
  async revokeAllOwn(userId: string): Promise<void> {
    const ctx = await auth.$context;
    await ctx.internalAdapter.deleteUserSessions(userId);
    await this.audit(userId, "sessions.revoked_all", { userId });
  }

  async listAll(userId?: string): Promise<AdminSessionView[]> {
    const { rows } = await this.pool.query<SessionRecord & { email: string; name: string | null; role: string | null }>(
      `SELECT s.id, s."userId", s."createdAt", s."updatedAt", s."expiresAt", s."ipAddress", s."userAgent",
              u.email, u.name, u.role
         FROM "session" s JOIN "user" u ON u.id = s."userId"
        WHERE s."expiresAt" > now() AND ($1::text IS NULL OR s."userId" = $1)
        ORDER BY s."updatedAt" DESC
        LIMIT 1000`, [userId ?? null]);
    return rows.map((r) => ({ ...toSessionView(r), user: { id: r.userId!, email: r.email, name: r.name, role: r.role } }));
  }

  async revokeSession(actorId: string, sessionId: string): Promise<void> {
    const { rows: [row] } = await this.pool.query<{ token: string; userId: string; role: string | null }>(
      `SELECT s.token, s."userId", u.role FROM "session" s JOIN "user" u ON u.id = s."userId" WHERE s.id = $1`, [sessionId]);
    if (!row) throw new NotFoundException({ code: "NOT_FOUND", message: "Sesión no encontrada." });
    this.assertNotOtherAdmin(actorId, row.userId, row.role);
    const ctx = await auth.$context;
    await ctx.internalAdapter.deleteSessions([row.token]);
    await this.audit(actorId, "session.revoked", { sessionId, userId: row.userId });
  }

  async revokeUserSessions(actorId: string, userId: string): Promise<void> {
    const { rows: [user] } = await this.pool.query<{ role: string | null }>(`SELECT role FROM "user" WHERE id = $1`, [userId]);
    if (!user) throw new NotFoundException({ code: "NOT_FOUND", message: "Usuario no encontrado." });
    this.assertNotOtherAdmin(actorId, userId, user.role);
    const ctx = await auth.$context;
    await ctx.internalAdapter.deleteUserSessions(userId);
    await this.audit(actorId, "user_sessions.revoked", { userId });
  }

  /** Same rule as the admin plugin hooks (D-029): an admin does not act on another admin. */
  private assertNotOtherAdmin(actorId: string, targetUserId: string, targetRole: string | null) {
    const isAdmin = (targetRole ?? "").split(",").map((r) => r.trim()).includes("admin");
    if (isAdmin && targetUserId !== actorId) {
      throw new ForbiddenException({ code: "FORBIDDEN", message: "Un admin no puede cerrar las sesiones de otro admin." });
    }
  }

  private async audit(actorId: string, action: string, details: object) {
    await this.pool.query("INSERT INTO audit_log (actor_id, action, details) VALUES ($1, $2, $3)", [actorId, action, details]);
  }
}
