/**
 * Ports of the risk module. The Postgres adapters implement them; unit tests use in-memory fakes.
 * Replaces the earlier `PublishedRiskService` draft (codex-risk), whose reader contract is kept here.
 */
import type { Calibration, ProfileSnapshot, RiskInput } from './risk-engine.js';
import type { HazardType, RiskLevel, StoredRiskResult } from './risk-api.mapper.js';
import type { RowData } from './risk-input.mapper.js';

export type IngestionStatus = 'draft' | 'in_review' | 'published' | 'replaced' | 'rejected' | 'failed';

/** Consistent snapshot of one edition: every non-deleted property with its households, already bridged to the engine. */
export interface EditionSnapshot { ingestionId: string; status: IngestionStatus; properties: RiskInput[] }

export const EDITION_READER = 'RISK_EDITION_READER';
export interface PublishedEditionReader {
  /** Id of the single published edition, or null. */
  publishedIngestionId(): Promise<string | null>;
  /** Null when the edition does not exist or is soft-deleted. */
  readEdition(ingestionId: string): Promise<EditionSnapshot | null>;
}

export interface PropertyFilter {
  locality?: string; neighborhood?: string; zoneId?: string; hazardType?: HazardType; level?: RiskLevel;
  /** Return rows with rank strictly greater than this one. */
  afterRank?: number;
  limit: number;
}
/** A persisted result joined with the property columns the GeoJSON needs. */
export interface ListedProperty {
  result: StoredRiskResult;
  zoneId: string; neighborhood: string; locality: string; hazardType: string | null; people: number;
  latitude: number; longitude: number;
}
export interface PropertyRecord { result: StoredRiskResult; data: RowData }

export const RESULT_STORE = 'RISK_RESULT_STORE';
export interface RiskResultStore {
  /** Replaces (upsert + soft delete of stale rows) the results of one edition and method, atomically. */
  saveEdition(calibration: Calibration, profile: ProfileSnapshot, rows: readonly StoredRiskResult[]): Promise<void>;
  loadCalibration(ingestionId: string, methodId: string): Promise<Calibration | null>;
  listProperties(ingestionId: string, methodId: string, filter: PropertyFilter): Promise<{ rows: ListedProperty[]; total: number }>;
  getProperty(ingestionId: string, methodId: string, propertyId: string): Promise<PropertyRecord | null>;
  allResults(ingestionId: string, methodId: string): Promise<StoredRiskResult[]>;
}
