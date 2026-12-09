import { Controller, Get } from "@nestjs/common";
import { Roles, Session, UserSession } from "@thallesp/nestjs-better-auth";

@Controller("api")
export class MeController {
  /** Any authenticated user (contract `getCurrentSession`). */
  @Get("me")
  me(@Session() s: UserSession) {
    const user = s.user as { id: string; email: string; role?: string | null; zoneId?: string | null };
    return { id: user.id, email: user.email, role: user.role ?? null, zoneId: user.zoneId ?? null };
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
