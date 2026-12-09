import type { RiskEdition } from "./types.js";

export const RISK_PORT = "RISK_PORT";

/**
 * Port through which the plan consumes the Risk Engine (contract in BOARD.md).
 * Returns the published edition with its computed risk, or null if no edition is published.
 * Throws `RiskUnavailableError` when the edition has no risk results.
 */
export interface RiskPort {
  publishedEdition(): Promise<RiskEdition | null>;
}

export class RiskUnavailableError extends Error {}
