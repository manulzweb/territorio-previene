import { HttpException, HttpStatus } from "@nestjs/common";

/** Contract `ErrorCode` values used by the ingestion routes. Messages are user-facing (Spanish). */
export type IngestionErrorCode =
  | "VALIDATION_ERROR" | "NOT_FOUND" | "CONFLICT" | "PIPELINE_FAILED" | "JUSTIFICATION_REQUIRED" | "RISK_UNAVAILABLE";
const STATUS: Readonly<Record<IngestionErrorCode, HttpStatus>> = {
  VALIDATION_ERROR: HttpStatus.BAD_REQUEST, NOT_FOUND: HttpStatus.NOT_FOUND, CONFLICT: HttpStatus.CONFLICT,
  PIPELINE_FAILED: HttpStatus.UNPROCESSABLE_ENTITY, JUSTIFICATION_REQUIRED: HttpStatus.UNPROCESSABLE_ENTITY,
  RISK_UNAVAILABLE: HttpStatus.SERVICE_UNAVAILABLE,
};

/** HttpException whose body is the contract `Error` schema: `{ code, message, details? }`. */
export function ingestionError(code: IngestionErrorCode, message: string, details?: Record<string, unknown>): HttpException {
  return new HttpException(details ? { code, message, details } : { code, message }, STATUS[code]);
}
