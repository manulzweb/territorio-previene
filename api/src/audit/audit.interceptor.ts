import { type CallHandler, type ExecutionContext, HttpException, Injectable, type NestInterceptor, SetMetadata } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { Request, Response } from "express";
import { type Observable, tap } from "rxjs";
import { AuditService } from "./audit.service.js";

export const AUDITED_KEY = "audit:action";
export const NOT_AUDITED_KEY = "audit:skip";

/** Roles whose actions are audited (family self-service and anonymous visitors are not staff actions). */
export const AUDITED_ROLES = new Set(["admin", "planner", "field", "planificador", "campo"]);
const MUTATING = new Set(["POST", "PUT", "PATCH", "DELETE"]);

/**
 * Names the audit action of a handler. Mutating handlers are audited even without it (the name is derived from
 * controller and method); read handlers are audited only with it, for exports and reports that leave the system.
 */
export const Audited = (action: string, entityType?: string) => SetMetadata(AUDITED_KEY, { action, entityType });
/** Opts a mutating handler out of the automatic audit (it records a richer entry itself). */
export const NotAudited = () => SetMetadata(NOT_AUDITED_KEY, true);

/** "IngestionsController" + "publish" → "ingestions.publish". */
export function deriveAction(controller: string, handler: string): string {
  const base = controller.replace(/Controller$/, "").replace(/([a-z0-9])([A-Z])/g, "$1_$2").toLowerCase();
  return `${base}.${handler.replace(/([a-z0-9])([A-Z])/g, "$1_$2").toLowerCase()}`;
}

/** The first route parameter identifies the entity: `ingestionId` → ("ingestion", value). */
export function entityFromParams(params: Record<string, string> | undefined): { entityType: string | null; entityId: string | null } {
  const entry = Object.entries(params ?? {}).find(([k]) => /Id$/.test(k));
  if (!entry) return { entityType: null, entityId: null };
  return { entityType: entry[0].replace(/Id$/, "").replace(/([a-z0-9])([A-Z])/g, "$1_$2").toLowerCase(), entityId: entry[1] };
}

/**
 * Records one audit entry per audited staff request, after the response is known (success or failure).
 * Only route params, the names of query keys and the status code are stored: never bodies, files or query values.
 */
@Injectable()
export class AuditInterceptor implements NestInterceptor {
  constructor(private readonly reflector: Reflector, private readonly audit: AuditService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== "http") return next.handle();
    const req = context.switchToHttp().getRequest<Request & { user?: { id: string; role?: string | null } | null }>();
    const handler = context.getHandler();
    const named = this.reflector.get<{ action: string; entityType?: string } | undefined>(AUDITED_KEY, handler);
    const skip = this.reflector.get<boolean | undefined>(NOT_AUDITED_KEY, handler);
    const user = req.user;
    if (skip || !user || !AUDITED_ROLES.has(user.role ?? "") || (!named && !MUTATING.has(req.method))) return next.handle();

    const started = Date.now();
    const params = req.params as Record<string, string>;
    const fromParams = entityFromParams(params);
    const base = {
      actorId: user.id,
      actorRole: user.role ?? null,
      action: named?.action ?? deriveAction(context.getClass().name, handler.name),
      entityType: named?.entityType ?? fromParams.entityType,
      entityId: fromParams.entityId,
      ingestionId: params?.ingestionId ?? null,
    };
    const details = (status: number) => ({
      method: req.method,
      route: (req.route as { path?: string } | undefined)?.path ?? null,
      params,
      queryKeys: Object.keys(req.query ?? {}),
      status,
      durationMs: Date.now() - started,
    });
    return next.handle().pipe(tap({
      next: () => {
        const status = context.switchToHttp().getResponse<Response>().statusCode;
        void this.audit.record({ ...base, outcome: "success", details: details(status) });
      },
      error: (err: unknown) => {
        const status = err instanceof HttpException ? err.getStatus() : 500;
        void this.audit.record({ ...base, outcome: "failure", details: details(status) });
      },
    }));
  }
}
