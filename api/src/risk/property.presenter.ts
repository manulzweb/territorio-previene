/** Persisted risk + cleaned row -> contract v1.0.0 DTOs (`PropertyCollection`, `PropertyDetail`). Pure functions. */
import { hazardFromStored, isHazardType, isRiskLevel, type HazardType, type RiskComponents, type RiskLevel, type Contribution } from './risk-api.mapper.js';
import { bool, isImputed, sourceColumn, text, type RowData, type RowKey } from './risk-input.mapper.js';
import type { ListedProperty, PropertyFilter, PropertyRecord } from './risk.ports.js';

export type Provenance = 'synthetic_challenge' | 'calculated';
export interface PropertyFeatureProps {
  propertyId: string; score: number; level: RiskLevel; rank: number; zoneId: string; neighborhood: string; locality: string;
  hazardType: HazardType; people: number; flags: string[];
}
export interface PropertyFeature { type: 'Feature'; geometry: { type: 'Point'; coordinates: [number, number] }; properties: PropertyFeatureProps }
export interface PropertyCollection {
  type: 'FeatureCollection'; features: PropertyFeature[]; nextCursor: string | null; total: number; methodId: string; provenance: Provenance;
}
export interface Variable { name: string; value: string; nature: 'observed' | 'estimated' | 'imputed' }
export interface PropertyDetail {
  propertyId: string; score: number; level: RiskLevel; rank: number; methodId: string; revision: string;
  unclippedScore: number; referenceScore: number;
  components: RiskComponents; contributions: Contribution[]; flags: string[];
  approxAddress: string; neighborhood: string; locality: string; zoneId: string; hazardType: HazardType;
  people: number; childrenUnder5: number; olderAdults: number; peopleWithDisability: number;
  variables: Variable[];
}

export class QueryError extends Error {}

function hazardOf(stored: string | null, propertyId: string): HazardType {
  const h = hazardFromStored(stored);
  if (h === null) throw new Error(`Tipo de amenaza desconocido para ${propertyId}: ${String(stored)}`);
  return h;
}

export function toFeature(l: ListedProperty): PropertyFeature {
  const r = l.result;
  return {
    type: 'Feature',
    geometry: { type: 'Point', coordinates: [l.longitude, l.latitude] },
    properties: {
      propertyId: r.propertyId, score: r.score, level: r.level, rank: r.rank, zoneId: l.zoneId, neighborhood: l.neighborhood,
      locality: l.locality, hazardType: hazardOf(l.hazardType, r.propertyId), people: l.people, flags: r.flags,
    },
  };
}

export const encodeCursor = (rank: number): string => Buffer.from(`rank:${rank}`, 'utf8').toString('base64url');
export function decodeCursor(cursor: string): number {
  const m = /^rank:(\d{1,9})$/.exec(Buffer.from(cursor, 'base64url').toString('utf8'));
  if (!m) throw new QueryError('cursor inválido');
  return Number(m[1]);
}

const optionalString = (q: Readonly<Record<string, unknown>>, key: string): string | undefined => {
  const v = q[key];
  if (v === undefined) return undefined;
  if (typeof v !== 'string' || v.trim() === '') throw new QueryError(`${key} debe ser un texto no vacío`);
  return v;
};

/** Validates `GET /properties` query parameters (contract v1.0.0). Throws `QueryError` on invalid input. */
export function parsePropertyQuery(q: Readonly<Record<string, unknown>>): PropertyFilter {
  const known = new Set(['locality', 'neighborhood', 'zoneId', 'hazardType', 'level', 'limit', 'cursor']);
  const unknown = Object.keys(q).filter(k => !known.has(k));
  if (unknown.length) throw new QueryError(`Parámetros desconocidos: ${unknown.join(', ')}`);
  const hazardType = optionalString(q, 'hazardType');
  if (hazardType !== undefined && !isHazardType(hazardType)) throw new QueryError('hazardType debe ser flood, landslide o wildfire');
  const level = optionalString(q, 'level');
  if (level !== undefined && !isRiskLevel(level)) throw new QueryError('level debe ser low, medium, high o critical');
  const rawLimit = optionalString(q, 'limit');
  const limit = rawLimit === undefined ? 100 : Number(rawLimit);
  if (!Number.isInteger(limit) || limit < 1 || limit > 1000) throw new QueryError('limit debe ser un entero entre 1 y 1000');
  const cursor = optionalString(q, 'cursor');
  return {
    locality: optionalString(q, 'locality'), neighborhood: optionalString(q, 'neighborhood'), zoneId: optionalString(q, 'zoneId'),
    hazardType, level, limit, afterRank: cursor === undefined ? undefined : decodeCursor(cursor),
  };
}

/** `rows` holds up to limit + 1 rows: the extra one only signals that another page exists. */
export function toCollection(rows: readonly ListedProperty[], total: number, limit: number, methodId: string, provenance: Provenance): PropertyCollection {
  const page = rows.slice(0, limit);
  const last = page[page.length - 1];
  return {
    type: 'FeatureCollection', features: page.map(toFeature),
    nextCursor: rows.length > limit && last ? encodeCursor(last.result.rank) : null, total, methodId, provenance,
  };
}

const intOf = (data: RowData, key: RowKey): number => {
  const n = Number(text(data, key) ?? 0);
  return Number.isFinite(n) ? n : 0;
};

/** Input variables shown in the detail, by source column name, with their nature. */
export function variablesOf(data: RowData): Variable[] {
  const coordinates: 'observed' | 'estimated' = bool(data, 'coordinatesCorrected') === true ? 'estimated' : 'observed';
  const entries: Array<[RowKey, Variable['nature']]> = [
    ['hazardType', 'observed'], ['hazardLevel', 'observed'], ['watercourseDistanceM', 'observed'], ['slopePct', 'observed'],
    ['vegetationDistanceM', 'observed'],
    ['mainMaterial', isImputed(data, 'mainMaterial') ? 'imputed' : 'observed'],
    ['structuralCondition', isImputed(data, 'structuralCondition') ? 'imputed' : 'observed'],
    ['occupancyType', 'observed'], ['previousEvents', 'observed'], ['hasSewerage', 'observed'], ['hasRetainingWall', 'observed'],
    ['people', 'observed'], ['childrenUnder5', 'observed'], ['olderAdults', 'observed'], ['peopleWithDisability', 'observed'],
    ['latitude', coordinates], ['longitude', coordinates],
  ];
  return entries.flatMap(([key, nature]) => {
    const v = text(data, key);
    return v === null ? [] : [{ name: sourceColumn(key), value: v, nature }];
  });
}

export function toDetail(rec: PropertyRecord, methodId: string): PropertyDetail {
  const r = rec.result, d = rec.data;
  return {
    propertyId: r.propertyId, score: r.score, level: r.level, rank: r.rank, methodId, revision: r.revision,
    unclippedScore: r.unclippedScore, referenceScore: r.referenceScore,
    components: r.components, contributions: r.contributions, flags: r.flags,
    approxAddress: text(d, 'approxAddress') ?? '', neighborhood: text(d, 'neighborhood') ?? '', locality: text(d, 'locality') ?? '',
    zoneId: text(d, 'zoneId') ?? '', hazardType: hazardOf(text(d, 'hazardType'), r.propertyId),
    people: intOf(d, 'people'), childrenUnder5: intOf(d, 'childrenUnder5'), olderAdults: intOf(d, 'olderAdults'),
    peopleWithDisability: intOf(d, 'peopleWithDisability'),
    variables: variablesOf(d),
  };
}
