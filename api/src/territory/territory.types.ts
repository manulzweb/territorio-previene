/** Types for `GET /zones` and `GET /public/aggregates` (docs/contracts/openapi.yaml v1.0.0). */

export const RISK_LEVELS = ["low", "medium", "high", "critical"] as const;
export type RiskLevel = (typeof RISK_LEVELS)[number];
export type HazardType = "flood" | "landslide" | "wildfire";
export type HazardLevel = "low" | "medium" | "high";
export type ZoneElement = "zone" | "watercourse";
export type Provenance = "synthetic_challenge" | "calculated";
export type TerritorialLevel = "zone" | "neighborhood";
export const TERRITORIAL_LEVELS: readonly TerritorialLevel[] = ["zone", "neighborhood"];

export type LevelCounts = Record<RiskLevel, number>;

export interface VulnerablePeople {
  childrenUnder5: number;
  olderAdults: number;
  peopleWithDisability: number;
}

export interface Geometry {
  type: string;
  coordinates: unknown[];
}

/** Zone feature as stored by the ingestion (raw GeoJSON feature). */
export interface ZoneFeatureRecord {
  zoneId: string | null;
  geometry: Geometry | null;
  properties: Record<string, unknown>;
}

/** Internal per-property row. Never leaves the service in public output. */
export interface PropertyRecord {
  propertyId: string;
  zoneId: string | null;
  neighborhood: string | null;
  people: number;
  childrenUnder5: number;
  olderAdults: number;
  peopleWithDisability: number;
}

/** Contract `ZoneFeatureProps`. */
export interface ZoneFeatureProps {
  zoneId: string;
  zoneName: string;
  hazardType: HazardType | null;
  locality?: string;
  hazardSource?: string;
  neighborhoods?: string[];
  rainThresholdMmH?: number;
  hazardLevel: HazardLevel | null;
  element: ZoneElement;
}

/**
 * Per-zone aggregates (extension of `ZoneFeatureProps`, pending in the contract).
 * Values are per `zoneId`, repeated on every `element: zone` feature of that zone; null on watercourses.
 * Risk fields are null when the published edition has no risk results.
 */
export interface ZoneRiskStats {
  propertyCount: number;
  people: number;
  propertiesByLevel: LevelCounts | null;
  peopleByLevel: LevelCounts | null;
  highCriticalShare: number | null;
  vulnerableInCritical: VulnerablePeople | null;
}

export type ZoneFeatureOut = ZoneFeatureProps & { [K in keyof ZoneRiskStats]: ZoneRiskStats[K] | null };

export interface ZoneCollection {
  type: "FeatureCollection";
  features: Array<{ type: "Feature"; geometry: Geometry | null; properties: ZoneFeatureOut }>;
  provenance: Provenance;
  /** Extension: false when risk results are not available for the published edition. */
  riskAvailable: boolean;
}

export type MaskedLevelCounts = Record<RiskLevel, number | null>;

export interface PublicUnit {
  code: string;
  name: string;
  /** Upper median level (see `medianLevel`). */
  level: RiskLevel;
  propertyCount: number;
  /** Union of hazard-zone polygons; null for `grouped`, `no-zone` and units without polygons. */
  geometry: Geometry | null;
  /** Extension: masked distribution (null = fewer than 5 or too concentrated; see public-aggregates.ts). */
  propertiesByLevel: MaskedLevelCounts;
  /** Extension: (high + critical) / scored properties, rounded to 0.1, masked like the counts. */
  highCriticalShare: number | null;
}

export interface PublicAggregates {
  territorialLevel: TerritorialLevel;
  units: PublicUnit[];
  provenance: Provenance;
}
