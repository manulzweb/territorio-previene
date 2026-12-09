import { HttpException, HttpStatus } from '@nestjs/common';

/** Contract `ErrorCode` values used by the risk routes. Messages are user-facing (Spanish). */
export type RiskErrorCode = 'VALIDATION_ERROR' | 'NOT_FOUND' | 'CONFLICT' | 'NO_PUBLISHED_EDITION' | 'INCONSISTENT_RISK_PROFILE' | 'RISK_UNAVAILABLE';
const STATUS: Readonly<Record<RiskErrorCode, HttpStatus>> = {
  VALIDATION_ERROR: HttpStatus.BAD_REQUEST, NOT_FOUND: HttpStatus.NOT_FOUND, CONFLICT: HttpStatus.CONFLICT,
  NO_PUBLISHED_EDITION: HttpStatus.CONFLICT, INCONSISTENT_RISK_PROFILE: HttpStatus.CONFLICT, RISK_UNAVAILABLE: HttpStatus.SERVICE_UNAVAILABLE,
};

/** HttpException whose body is the contract `Error` schema: `{ code, message, details? }`. */
export function riskError(code: RiskErrorCode, message: string, details?: Record<string, unknown>): HttpException {
  return new HttpException(details ? { code, message, details } : { code, message }, STATUS[code]);
}

/** Postgres "undefined_table": 002_risk.sql not applied yet. */
export const isMissingTable = (e: unknown): boolean => typeof e === 'object' && e !== null && (e as { code?: unknown }).code === '42P01';
