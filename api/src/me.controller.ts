import { Controller, Get } from "@nestjs/common";
import { Roles, Session, UserSession } from "@thallesp/nestjs-better-auth";

@Controller("api")
export class MeController {
  /** Cualquier usuario autenticado. */
  @Get("me")
  me(@Session() s: UserSession) {
    return { id: s.user.id, email: s.user.email, rol: (s.user as { role?: string }).role };
  }

  /** Solo admin: base de las vistas V11–V15 (carga, validación, KPIs, usuarios). */
  @Roles(["admin"])
  @Get("admin/ping")
  adminPing() {
    return { ok: true, rol: "admin" };
  }

  /** Solo planificador: base de plan, simulación, zonas de campo e invitaciones. */
  @Roles(["planificador"])
  @Get("planificador/ping")
  planificadorPing() {
    return { ok: true, rol: "planificador" };
  }
}
