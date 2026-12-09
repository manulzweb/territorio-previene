import { Catch, HttpException, type ArgumentsHost, type ExceptionFilter } from "@nestjs/common";
import type { Response } from "express";

const DEFAULT_CODES: Partial<Record<number, string>> = {
  400: "VALIDATION_ERROR", 401: "UNAUTHORIZED", 403: "FORBIDDEN", 404: "NOT_FOUND", 409: "CONFLICT",
  413: "PAYLOAD_TOO_LARGE", 503: "RISK_UNAVAILABLE",
};

/**
 * Contract `Error` body `{ code, message, details? }`. Keeps the specific `code` a handler threw
 * (e.g. FIELD_ZONE_NOT_ASSIGNED, NO_PUBLISHED_EDITION) and falls back to the generic code of the status.
 */
@Catch(HttpException)
export class ApiErrorsFilter implements ExceptionFilter {
  catch(exception: HttpException, host: ArgumentsHost): void {
    const status = exception.getStatus();
    const original = exception.getResponse();
    const body = typeof original === "string" ? { message: original } : (original as Record<string, unknown>);
    const code = typeof body.code === "string" ? body.code : DEFAULT_CODES[status] ?? "ERROR";
    const raw = body.message;
    const message = typeof raw === "string" ? raw : Array.isArray(raw) ? raw.join("; ") : exception.message;
    host.switchToHttp().getResponse<Response>().status(status)
      .json({ code, message, ...(body.details !== undefined ? { details: body.details } : {}) });
  }
}
