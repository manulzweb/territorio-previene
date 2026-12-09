import { Controller, Get, Inject } from "@nestjs/common";
import { Roles, Session, UserSession } from "@thallesp/nestjs-better-auth";

import type { Pool } from "pg";
import { PG_POOL } from "./db/db.module.js";
import { findAssignedZone } from "./field/assigned-zone.js";

@Controller("api")
export class MeController {
  constructor(@Inject(PG_POOL) private readonly pool: Pool) {}

  /** Any authenticated user (contract `getCurrentSession`). */
  @Get("me")
  async me(@Session() s: UserSession) {
    const user = s.user as { id: string; email: string; role?: string | null; zoneId?: string | null };
    const zoneId = user.role === "field" || user.role === "campo" ? await findAssignedZone(this.pool, user.id) : null;
    return { id: user.id, email: user.email, role: user.role ?? null, zoneId };
  }

  /** Admin only: base for views V11–V15 (upload, validation, KPIs, users). RBAC smoke test, outside the contract. */
  @Roles(["admin"])
  @Get("admin/ping")
  adminPing() {
    return { ok: true, role: "admin" };
  }

  /** Planner only: plan, simulation, field zones and invitations. RBAC smoke test, outside the contract. */
  @Roles(["planner"])
  @Get("planner/ping")
  plannerPing() {
    return { ok: true, role: "planner" };
  }
}
