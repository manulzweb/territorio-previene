import type { PropertyRecord, RiskLevel, ZoneFeatureRecord } from "./territory.types.js";

export const TERRITORY_DATA_PORT = "TERRITORY_DATA_PORT";
export const RISK_LEVEL_PORT = "RISK_LEVEL_PORT";

/** Published edition data (ingestion tables owned by claude-backend). */
export interface TerritoryDataPort {
  /** Id of the published, not soft-deleted ingestion, or null. */
  publishedIngestionId(): Promise<string | null>;
  zoneFeatures(ingestionId: string): Promise<ZoneFeatureRecord[]>;
  properties(ingestionId: string): Promise<PropertyRecord[]>;
}

/** Risk results (table owned by codex-risk). */
export interface RiskLevelPort {
  /** Level per propertyId, or null when risk results are not available ("no risk available"). */
  levels(ingestionId: string): Promise<ReadonlyMap<string, RiskLevel> | null>;
}
