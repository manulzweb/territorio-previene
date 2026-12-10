/** Intervention Engine types (T06). Aligned with the plan schemas of docs/contracts/openapi.yaml v1.0.0. */

export const RISK_LEVELS = ["low", "medium", "high", "critical"] as const;
export type RiskLevel = (typeof RISK_LEVELS)[number];

/** The four official measures, in the evaluation order of docs/sdd/10. */
export const MEASURES = ["relocate", "mitigate", "monitor_control", "communicate"] as const;
export type Measure = (typeof MEASURES)[number];

export const HAZARD_TYPES = ["flood", "landslide", "wildfire"] as const;
export type HazardType = (typeof HAZARD_TYPES)[number];

/** SDD symbols: A = hazard, VF = physicalVulnerability, VS = socialVulnerability, E = exposure. */
export interface RiskComponents {
  hazard: number;
  physicalVulnerability: number;
  socialVulnerability: number;
  exposure: number;
}

/** Active risk engine profile (weights, reference and level cuts). */
export interface RiskProfile {
  methodId: string;
  w1: number;
  w2: number;
  rRef: number;
  cuts: { medium: number; high: number; critical: number };
}

/** A property already scored by the Risk Engine, with the inputs the plan rules need. */
export interface PropertyRisk {
  propertyId: string;
  zoneId: string;
  hazardType: string;
  score: number;
  level: RiskLevel;
  components: RiskComponents;
  flags: string[];
  people: number;
  childrenUnder5: number;
  olderAdults: number;
  peopleWithDisability: number;
  households: number;
  householdsAcceptingNotifications: number;
  watercourseDistanceM: number | null;
  vegetationDistanceM: number | null;
  slopePct: number | null;
  previousEvents: number;
  /** Source value as given in the data (e.g. "Informal"); mapped in config.ts. */
  occupancyType: string | null;
  /** Source value as given in the data (e.g. "Malo"); mapped in config.ts. */
  structuralCondition: string | null;
}

export interface RiskEdition {
  ingestionId: string;
  profile: RiskProfile;
  properties: PropertyRisk[];
  zoneNames?: Record<string, string>;
}

/** Editable plan assumptions: multipliers in [0,1] (SDD symbols A and VF). */
export interface RiskFactors {
  hazard: number;
  physicalVulnerability: number;
}

export type StructuralConditionKey = "good" | "fair" | "poor" | "unknown";
export type OccupancyTypeKey = "formal" | "informal";

export interface RelocationThresholds {
  maxWatercourseDistanceM: number;
  minSlopePct: number;
  maxVegetationDistanceM: number;
}

export interface PlanConfig {
  planId: string;
  relocationThresholds: RelocationThresholds;
  /** Minimum share of high/critical properties in a zone to recommend mitigation. */
  mitigateMinShare: number;
  improvableConditions: StructuralConditionKey[];
  informalOccupancies: OccupancyTypeKey[];
  factors: RiskFactors;
  /** Relative variation of the sensitivity analysis (±20 %). */
  sensitivity: number;
}

export type Effect = "zero_exposure" | "reduced_hazard" | "reduced_physical_vulnerability";

export interface MeasureAssignment {
  propertyId: string;
  /** First applicable measure in rule order. */
  mainMeasure: Measure;
  measures: Measure[];
  /** Rules (R1…R4) that matched, cited in the explanation. */
  rules: string[];
  effects: Effect[];
}

export interface PropertySimulation {
  propertyId: string;
  scoreBefore: number;
  levelBefore: RiskLevel;
  scoreAfter: number;
  levelAfter: RiskLevel;
  /** The property drops at least one level. */
  levelDrops: boolean;
  /** Relocation lowers exposure only; the original site keeps its physical risk. */
  physicalRiskPersists: boolean;
}

export interface VulnerablePeople {
  childrenUnder5: number;
  olderAdults: number;
  peopleWithDisability: number;
}

export interface ReductionTarget {
  criticalBefore: number;
  criticalAfter: number;
  /** Critical properties whose main measure is works on site (R2). */
  criticalMitigated: number;
  /** Critical properties whose main measure is relocation (R1). */
  criticalRelocated: number;
  /** Critical properties that leave the critical level. */
  criticalLowered: number;
  /** Residents of properties that leave the critical level. */
  criticalPeopleLowered: number;
  /** Properties that drop at least one level. */
  propertiesLowered: number;
  /** People living in `propertiesLowered`. */
  peopleLowered: number;
  propertiesLoweredByMitigation: number;
  propertiesLoweredByRelocation: number;
  criticalPeopleBefore: number;
  criticalPeopleAfter: number;
  vulnerableCriticalBefore: VulnerablePeople;
  vulnerableCriticalAfter: VulnerablePeople;
  provenance: "projected_scenario";
}

export interface SensitivityScenario {
  label: "optimistic" | "base" | "conservative";
  factors: RiskFactors;
  criticalAfter: number;
  criticalMitigated: number;
  criticalRelocated: number;
  propertiesLowered: number;
  peopleLowered: number;
}

export interface AppliedRule {
  id: string;
  measure: Measure;
  description: string;
  propertyCount: number;
  peopleCount: number;
}

export interface CostLine {
  item: string;
  quantity: number | null;
  unit: string;
  unitCostCop: number | null;
  subtotalCop: number | null;
  note?: string;
}

export interface ZoneCost {
  knownTotalCop: number;
  complete: boolean;
  lines: CostLine[];
  note: string;
}

export interface InterventionScenario {
  propertiesTreated: number;
  peopleProtected: number;
  criticalLowered: number;
  cost: ZoneCost | null;
}

export interface InterventionComparison {
  criticalProperties: number;
  mitigate: InterventionScenario;
  relocate: InterventionScenario;
}

export interface PlanProperty {
  propertyId: string;
  order: number;
  mainMeasure: Measure;
  measures: Measure[];
  rules: string[];
  scoreBefore: number;
  levelBefore: RiskLevel;
  scoreAfter: number;
  levelAfter: RiskLevel;
  levelDrops: boolean;
  physicalRiskPersists: boolean;
  people: number;
}

export interface PlanZone {
  zoneId: string;
  zoneName?: string;
  hazardType?: HazardType;
  priority: number;
  priorityIndex: number;
  measure: Measure;
  rule: string;
  rules: AppliedRule[];
  propertyCount: number;
  peopleCount: number;
  highCriticalProperties: number;
  highCriticalShare: number;
  target: ReductionTarget;
  sensitivity: SensitivityScenario[];
  cost: ZoneCost | null;
  reachableHouseholds: number;
  technicalVisits: number;
  interventionComparison: InterventionComparison;
}

export interface PlanZoneDetail extends PlanZone {
  details: PlanProperty[];
}

export interface PlanAssumptions {
  factors: RiskFactors;
  relocationThresholds: RelocationThresholds;
  mitigateMinShare: number;
  note: string;
}

export interface PlanSummary {
  zoneCount: number;
  propertyCount: number;
  peopleCount: number;
  target: ReductionTarget;
  sensitivity: SensitivityScenario[];
  cost: ZoneCost | null;
  assumptions: PlanAssumptions;
}

export type LevelCounts = Record<RiskLevel, number>;

export interface PropertyLevelChange {
  propertyId: string;
  levelBefore: RiskLevel;
  levelAfter: RiskLevel;
}

/** Full plan as computed by the engine (zones carry per-property detail). */
export interface PlanResult {
  planId: string;
  ingestionId: string;
  methodId: string;
  assumptions: PlanAssumptions;
  zones: PlanZoneDetail[];
  summary: PlanSummary;
  /** Over every property of the selected zones, not only those in the plan. */
  levelCountsBefore: LevelCounts;
  levelCountsAfter: LevelCounts;
  peopleByLevelBefore: LevelCounts;
  changes: PropertyLevelChange[];
}

export interface PlanSimulationResult extends Omit<PlanResult, "zones" | "peopleByLevelBefore"> {
  label: "hypothetical_simulation";
  zones: PlanZone[];
}

/** Row of the challenge's costos_referencia.csv (source columns are read as-is). */
export interface CostReference {
  intervention: string;
  unit: string;
  referenceCostCop: number;
}

/** Works quantities the data does not include (meters, hectares); supplied by whoever simulates. */
export interface WorkQuantities {
  linearMeters?: number;
  hectares?: number;
}

export interface PlanOptions {
  factors?: Partial<RiskFactors>;
  /** Limits plan and target to these zones (priority is still computed across all). */
  zoneIds?: string[];
  costReferences?: CostReference[];
  workQuantities?: Record<string, WorkQuantities>;
}
