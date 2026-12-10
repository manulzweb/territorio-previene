/**
 * Pure engine (Spanish identifiers of SDD 09) <-> API/database vocabulary (English, NAMING.md v1.0.0).
 * Single translation point for levels, hazards, flags, components and contribution variables.
 */
import { raw, type Component, type Components, type Flag, type RiskResult, type Simulation } from './risk-engine.js';
import { riskProfile, type Level, type RiskProfile, type Threat } from './risk-profile.js';

export const RISK_LEVELS = ['low', 'medium', 'high', 'critical'] as const;
export type RiskLevel = (typeof RISK_LEVELS)[number];
export const HAZARD_TYPES = ['flood', 'landslide', 'wildfire'] as const;
export type HazardType = (typeof HAZARD_TYPES)[number];
export type ComponentName = 'hazard' | 'physicalVulnerability' | 'socialVulnerability' | 'exposure';
export interface RiskComponents { hazard: number; physicalVulnerability: number; socialVulnerability: number; exposure: number }
export interface Contribution { variable: string; component: ComponentName; contribution: number }

const LEVEL: Readonly<Record<Level, RiskLevel>> = { bajo: 'low', medio: 'medium', alto: 'high', critico: 'critical' };
/** Deliverable 2 keeps Spanish level values (NAMING.md §8.6). */
export const LEVEL_CSV: Readonly<Record<RiskLevel, Level>> = { low: 'bajo', medium: 'medio', high: 'alto', critical: 'critico' };
export const HAZARD: Readonly<Record<Threat, HazardType>> = { inundacion: 'flood', deslizamiento: 'landslide', incendio_forestal: 'wildfire' };
/** Values that may be stored in `tipo_amenaza` for an English hazard (source value until the ingestion migrates). */
export const HAZARD_STORED: Readonly<Record<HazardType, readonly string[]>> = {
  flood: ['flood', 'inundacion'], landslide: ['landslide', 'deslizamiento'], wildfire: ['wildfire', 'incendio_forestal'],
};
const FLAG: Readonly<Record<Flag, string>> = {
  dato_imputado: 'imputed_data', construccion_nueva_sin_visita: 'new_construction_unvisited', coordenada_corregida: 'coordinates_corrected',
};
const COMPONENT: Readonly<Record<Component, ComponentName>> = { A: 'hazard', VF: 'physicalVulnerability', VS: 'socialVulnerability', E: 'exposure' };
/** Engine term -> English variable (NAMING.md §8.1 JSON names; derived terms appended to NAMING.md). */
const VARIABLE: Readonly<Record<string, string>> = {
  nivel_amenaza: 'hazardLevel', distancia_cauce_m: 'watercourseDistanceM', pendiente_terreno_pct: 'slopePct',
  distancia_vegetacion_m: 'vegetationDistanceM', historial_zona: 'zoneEventHistory',
  material_predominante: 'mainMaterial', estado_estructural: 'structuralCondition', tipo_ocupacion: 'occupancyType',
  eventos_previos: 'previousEvents', sin_alcantarillado: 'noSewerage', sin_muro_contencion: 'noRetainingWall', sin_obra: 'noMitigationWorks',
  childrenUnder5: 'childrenUnder5', olderAdults: 'olderAdults', peopleWithDisability: 'peopleWithDisability',
  poblacion_vulnerable: 'vulnerablePeopleShare', grupo_sisben: 'sisbenGroup', tenencia: 'tenure', num_personas: 'people',
};

export const toLevel = (l: Level): RiskLevel => LEVEL[l];
export const toFlag = (f: Flag): string => FLAG[f];
export function toComponents(c: Components): RiskComponents {
  return { hazard: c.A, physicalVulnerability: c.VF, socialVulnerability: c.VS, exposure: c.E };
}
function toVariable(v: string): string {
  const name = VARIABLE[v];
  if (name === undefined) throw new Error(`Variable del motor sin nombre en inglés: ${v}`);
  return name;
}
export const isRiskLevel = (v: unknown): v is RiskLevel => typeof v === 'string' && (RISK_LEVELS as readonly string[]).includes(v);
export const isHazardType = (v: unknown): v is HazardType => typeof v === 'string' && (HAZARD_TYPES as readonly string[]).includes(v);
/** Stored hazard (either vocabulary) -> contract enum; null when unknown. */
export function hazardFromStored(v: string | null): HazardType | null {
  if (v === null) return null;
  return HAZARD_TYPES.find(h => HAZARD_STORED[h].includes(v)) ?? null;
}

/** One `risk_result` row (also the shape the plan adapter reads). */
export interface StoredRiskResult {
  propertyId: string;
  revision: string;
  score: number;
  /** 100·raw/R_ref without the 100 cap; defines the rank. */
  unclippedScore: number;
  /** R_raw = A·(w1·VF + w2·VS)·E, independent of the edition calibration. */
  rawScore: number;
  /** Unclipped score of the average property of the same hazard: referenceScore + Σ contributions = score. */
  referenceScore: number;
  level: RiskLevel;
  rank: number;
  components: RiskComponents;
  contributions: Contribution[];
  flags: string[];
}

export function toStored(r: RiskResult, p: RiskProfile = riskProfile): StoredRiskResult {
  return {
    propertyId: r.id_inmueble, revision: r.revision, score: r.puntaje, unclippedScore: r.puntajeSinRecorte,
    rawScore: raw(r.componentes, p), referenceScore: r.puntajeReferencia, level: toLevel(r.nivel), rank: r.posicion,
    components: toComponents(r.componentes),
    contributions: r.aportes.map(a => ({ variable: toVariable(a.variable), component: COMPONENT[a.componente], contribution: a.aporte })),
    flags: r.banderas.map(toFlag),
  };
}

/** Contract `PropertySimulationResult` (+ unclipped scores and `levelDrops`, appended to NAMING.md). */
export interface PropertySimulationResult {
  label: 'simulated_scenario';
  scoreBefore: number; scoreAfter: number;
  unclippedScoreBefore: number; unclippedScoreAfter: number;
  levelBefore: RiskLevel; levelAfter: RiskLevel; levelDrops: boolean;
  componentsAfter: RiskComponents;
}
export function toSimulationResult(s: Simulation): PropertySimulationResult {
  return {
    label: 'simulated_scenario', scoreBefore: s.puntajeAntes, scoreAfter: s.puntajeDespues,
    unclippedScoreBefore: s.puntajeSinRecorteAntes, unclippedScoreAfter: s.puntajeSinRecorteDespues,
    levelBefore: toLevel(s.nivelAntes), levelAfter: toLevel(s.nivelDespues), levelDrops: s.bajaDeNivel,
    componentsAfter: toComponents(s.componentesDespues),
  };
}

/** Deliverable 2: official header first, then auxiliary columns (allowed by SDD 09). Levels in Spanish. */
export function resultsCsv(rows: readonly StoredRiskResult[], methodId: string): string {
  const r2 = (x: number): number => Math.round(x * 100) / 100, r4 = (x: number): number => Math.round(x * 1e4) / 1e4;
  const header = 'id_inmueble,puntaje,nivel,posicion,puntaje_sin_recorte,method_id,revision,A,VF,VS,E,banderas';
  const cell = (v: string): string => (/[",\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  const lines = rows.map(r => [cell(r.propertyId), r2(r.score), LEVEL_CSV[r.level], r.rank, r2(r.unclippedScore), cell(methodId), cell(r.revision),
    r4(r.components.hazard), r4(r.components.physicalVulnerability), r4(r.components.socialVulnerability), r4(r.components.exposure),
    cell(r.flags.join('|'))].join(','));
  return [header, ...lines].join('\n') + '\n';
}
