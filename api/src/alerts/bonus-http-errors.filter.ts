import { Catch, HttpException, type ArgumentsHost, type ExceptionFilter } from "@nestjs/common";
import type { Response } from "express";

const codes: Partial<Record<number, string>> = {
  400: "VALIDATION_ERROR", 401: "UNAUTHORIZED", 403: "FORBIDDEN", 404: "NOT_FOUND",
  409: "CONFLICT", 410: "INVITATION_EXPIRED", 503: "RISK_UNAVAILABLE",
};

const planCodes: Record<string, string> = {
  SIN_EDICION_PUBLICADA: "NO_PUBLISHED_EDITION",
  PERFIL_RIESGO_INCONSISTENTE: "INCONSISTENT_RISK_PROFILE",
  RIESGO_NO_DISPONIBLE: "RISK_UNAVAILABLE",
};

@Catch(HttpException)
export class BonusHttpErrorsFilter implements ExceptionFilter {
  catch(exception: HttpException, host: ArgumentsHost): void {
    const status = exception.getStatus();
    const original = exception.getResponse();
    const response = host.switchToHttp().getResponse<Response>();
    const body = typeof original === "string" ? { message: original } : original as Record<string, unknown>;
    const legacyCode = typeof body.codigo === "string" ? planCodes[body.codigo] : undefined;
    const code = legacyCode ?? codes[status];
    const message = body.message ?? body.mensaje;
    response.status(status).json(code ? { code, message: typeof message === "string" ? message : exception.message } : original);
  }
}
