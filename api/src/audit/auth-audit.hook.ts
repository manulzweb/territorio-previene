import { Injectable } from "@nestjs/common";
import { AfterHook, type AuthHookContext, Hook } from "@thallesp/nestjs-better-auth";
import { APIError } from "better-auth/api";
import { AuditService } from "./audit.service.js";

/** Better Auth routes that change users or sessions; the action name is the route without slashes. */
const AUDITED_AUTH_PATHS: Record<string, string> = {
  "/admin/create-user": "users.create",
  "/admin/set-role": "users.set_role",
  "/admin/ban-user": "users.deactivate",
  "/admin/unban-user": "users.restore",
  "/admin/set-user-password": "users.set_password",
  "/admin/update-user": "users.update",
  "/admin/revoke-user-session": "sessions.revoke",
  "/admin/revoke-user-sessions": "sessions.revoke_all",
  "/admin/impersonate-user": "users.impersonate",
  "/admin/stop-impersonating": "users.stop_impersonating",
  "/admin/remove-user": "users.remove",
  "/sign-in/email": "auth.sign_in",
  "/sign-out": "auth.sign_out",
};

type Ctx = AuthHookContext & {
  context: AuthHookContext["context"] & {
    returned?: unknown;
    session?: { user?: { id?: string; role?: string | null } } | null;
    newSession?: { user?: { id?: string; role?: string | null } } | null;
  };
};

/**
 * Audits user administration and sign-in done through Better Auth (those routes are not Nest controllers,
 * so the AuditInterceptor never sees them). Stores ids and outcome only: never emails, passwords or tokens.
 */
@Hook()
@Injectable()
export class AuthAuditHook {
  constructor(private readonly audit: AuditService) {}

  @AfterHook()
  async afterAuth(ctx: AuthHookContext): Promise<void> {
    const c = ctx as Ctx;
    const action = AUDITED_AUTH_PATHS[c.path];
    if (!action) return;
    const failed = c.context.returned instanceof APIError;
    const actor = c.context.session?.user ?? c.context.newSession?.user;
    // Successful sign-ins of family users are self-service, not staff actions.
    if (action === "auth.sign_in" && !failed && actor?.role === "family") return;
    const body = (c.body ?? {}) as { userId?: unknown; role?: unknown };
    const created = !failed && action === "users.create"
      ? (c.context.returned as { user?: { id?: string } } | undefined)?.user?.id : undefined;
    const targetId = typeof body.userId === "string" ? body.userId : created;
    await this.audit.record({
      actorId: actor?.id ?? "anonymous",
      actorRole: actor?.role ?? null,
      action,
      entityType: targetId ? "user" : null,
      entityId: targetId ?? null,
      outcome: failed ? "failure" : "success",
      details: {
        route: c.path,
        ...(typeof body.role === "string" ? { role: body.role } : {}),
        ...(failed ? { status: (c.context.returned as APIError).statusCode } : {}),
      },
    });
  }
}
