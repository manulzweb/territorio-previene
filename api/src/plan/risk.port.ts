import type { RiskEdition } from "./types.js";

export const RISK_PORT = "RISK_PORT";

/**
 * Port through which the plan consumes the Risk Engine (contract in BOARD.md).
 * Returns the published edition with its computed risk, or null if no edition is published.
 * Throws `RiskUnavailableError` when the edition has no risk results or calibration, and
 * `RiskProfileMismatchError` when the stored calibration has an unexpected revision.
 */
export interface RiskPort {
  publishedEdition(): Promise<RiskEdition | null>;
}

export class RiskUnavailableError extends Error {}

/** The stored calibration belongs to another profile revision than the one the plan expects. */
export class RiskProfileMismatchError extends Error {}
