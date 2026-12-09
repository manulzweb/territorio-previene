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

export interface PublicUnit {
  code: string;
  name: string;
  /** Median level (see `medianLevel`); null when risk is not available. */
  level: RiskLevel | null;
  propertyCount: number;
  geometry: Geometry | null;
  /** Extension: distribution over properties with a risk result. */
  propertiesByLevel: LevelCounts | null;
  /** Extension: (high + critical) / properties with a risk result. */
  highCriticalShare: number | null;
}

export interface PublicAggregates {
  territorialLevel: TerritorialLevel;
  units: PublicUnit[];
  provenance: Provenance;
  riskAvailable: boolean;
  /** Extension: units with fewer than `MIN_PUBLIC_CELL` properties that were grouped or dropped. */
  suppressedUnitCount: number;
}
