import { Inject, Injectable } from '@nestjs/common';
import type { Pool } from 'pg';
import { PG_POOL } from '../db/db.module.js';
import type { Calibration, ProfileSnapshot } from './risk-engine.js';
import { HAZARD_STORED, isRiskLevel, type Contribution, type RiskComponents, type StoredRiskResult } from './risk-api.mapper.js';
import type { RowData } from './risk-input.mapper.js';
import type { ListedProperty, PropertyFilter, PropertyRecord, RiskResultStore } from './risk.ports.js';

interface ResultRow {
  property_id: string; revision: string; score: number; unclipped_score: number; raw_score: number; reference_score: number;
  level: string; rank: number; components: RiskComponents; contributions: Contribution[]; flags: string[];
}
const RESULT_COLUMNS = 'r.property_id, r.revision, r.score, r.unclipped_score, r.raw_score, r.reference_score, r.level, r.rank, r.components, r.contributions, r.flags';

function toResult(r: ResultRow): StoredRiskResult {
  if (!isRiskLevel(r.level)) throw new Error(`Nivel desconocido en risk_result: ${r.level}`);
  return {
    propertyId: r.property_id, revision: r.revision, score: r.score, unclippedScore: r.unclipped_score, rawScore: r.raw_score,
    referenceScore: r.reference_score, level: r.level, rank: r.rank, components: r.components, contributions: r.contributions, flags: r.flags,
  };
}

function isCalibration(v: unknown): v is Calibration {
  if (typeof v !== 'object' || v === null) return false;
  const c = v as Record<string, unknown>;
  return typeof c.methodId === 'string' && typeof c.revision === 'string' && typeof c.edicionId === 'string' && typeof c.count === 'number'
    && typeof c.rRef === 'number' && typeof c.eRef === 'number' && typeof c.maxEventosZona === 'number' && typeof c.referencia === 'object' && c.referencia !== null;
}

/**
 * Postgres `RiskResultStore` over `risk_calibration` / `risk_result` (002_risk.sql), joined with `inmueble` (001).
 * TODO(claude-backend migration): `inmueble` -> `property` and its Spanish columns -> NAMING.md §9.
 */
@Injectable()
export class PgRiskResultStore implements RiskResultStore {
  constructor(@Inject(PG_POOL) private readonly pool: Pool) {}

  async saveEdition(cal: Calibration, profile: ProfileSnapshot, rows: readonly StoredRiskResult[]): Promise<void> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      // Serializes concurrent recomputations of the same edition.
      await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`risk:${cal.edicionId}:${cal.methodId}`]);
      await client.query(
        `INSERT INTO risk_calibration (ingestion_id, method_id, revision, property_count, r_ref, e_ref, max_zone_events, profile, calibration)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
         ON CONFLICT (ingestion_id, method_id) DO UPDATE SET revision = EXCLUDED.revision, property_count = EXCLUDED.property_count,
           r_ref = EXCLUDED.r_ref, e_ref = EXCLUDED.e_ref, max_zone_events = EXCLUDED.max_zone_events, profile = EXCLUDED.profile,
           calibration = EXCLUDED.calibration, computed_at = now(), deleted_at = NULL`,
        [cal.edicionId, cal.methodId, cal.revision, cal.count, cal.rRef, cal.eRef, cal.maxEventosZona, JSON.stringify(profile), JSON.stringify(cal)],
      );
      await client.query(
        `INSERT INTO risk_result (ingestion_id, method_id, property_id, revision, score, unclipped_score, raw_score, reference_score,
                                  level, rank, components, contributions, flags)
         SELECT $1, $2, x."propertyId", x.revision, x.score, x."unclippedScore", x."rawScore", x."referenceScore",
                x.level, x.rank, x.components, x.contributions, x.flags
           FROM jsonb_to_recordset($3::jsonb) AS x("propertyId" text, revision text, score double precision, "unclippedScore" double precision,
                "rawScore" double precision, "referenceScore" double precision, level text, rank integer, components jsonb, contributions jsonb, flags jsonb)
         ON CONFLICT (ingestion_id, method_id, property_id) DO UPDATE SET revision = EXCLUDED.revision, score = EXCLUDED.score,
           unclipped_score = EXCLUDED.unclipped_score, raw_score = EXCLUDED.raw_score, reference_score = EXCLUDED.reference_score,
           level = EXCLUDED.level, rank = EXCLUDED.rank, components = EXCLUDED.components, contributions = EXCLUDED.contributions,
           flags = EXCLUDED.flags, computed_at = now(), deleted_at = NULL`,
        [cal.edicionId, cal.methodId, JSON.stringify(rows)],
      );
      // Properties no longer in the edition: soft delete only (D-030).
      await client.query(
        `UPDATE risk_result SET deleted_at = now()
          WHERE ingestion_id = $1 AND method_id = $2 AND deleted_at IS NULL AND NOT (property_id = ANY($3::text[]))`,
        [cal.edicionId, cal.methodId, rows.map(r => r.propertyId)],
      );
      await client.query('COMMIT');
    } catch (e) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw e;
    } finally {
      client.release();
    }
  }

  async loadCalibration(ingestionId: string, methodId: string): Promise<Calibration | null> {
    const { rows } = await this.pool.query<{ calibration: unknown }>(
      'SELECT calibration FROM risk_calibration WHERE ingestion_id = $1 AND method_id = $2 AND deleted_at IS NULL', [ingestionId, methodId]);
    const c = rows[0]?.calibration;
    if (c === undefined) return null;
    if (!isCalibration(c)) throw new Error('risk_calibration.calibration no tiene el formato esperado');
    return c;
  }

  async listProperties(ingestionId: string, methodId: string, f: PropertyFilter): Promise<{ rows: ListedProperty[]; total: number }> {
    const where = ['r.ingestion_id = $1', 'r.method_id = $2', 'r.deleted_at IS NULL', 'i.deleted_at IS NULL',
      'i.latitud IS NOT NULL', 'i.longitud IS NOT NULL'];
    const params: unknown[] = [ingestionId, methodId];
    const add = (sql: string, v: unknown): void => { params.push(v); where.push(sql.replace('?', `$${params.length}`)); };
    if (f.locality !== undefined) add('i.localidad = ?', f.locality);
    if (f.neighborhood !== undefined) add('i.barrio = ?', f.neighborhood);
    if (f.zoneId !== undefined) add('i.id_zona = ?', f.zoneId);
    if (f.hazardType !== undefined) add('i.tipo_amenaza = ANY(?::text[])', HAZARD_STORED[f.hazardType]);
    if (f.level !== undefined) add('r.level = ?', f.level);
    const from = 'FROM risk_result r JOIN inmueble i ON i.ingesta_id = r.ingestion_id AND i.id_inmueble = r.property_id';
    const total = await this.pool.query<{ n: number }>(`SELECT count(*)::int AS n ${from} WHERE ${where.join(' AND ')}`, params);
    if (f.afterRank !== undefined) add('r.rank > ?', f.afterRank);
    params.push(f.limit);
    const { rows } = await this.pool.query<ResultRow & { id_zona: string | null; barrio: string | null; localidad: string | null;
      tipo_amenaza: string | null; num_personas: number | null; latitud: number; longitud: number }>(
      `SELECT ${RESULT_COLUMNS}, i.id_zona, i.barrio, i.localidad, i.tipo_amenaza, i.num_personas, i.latitud, i.longitud
         ${from} WHERE ${where.join(' AND ')} ORDER BY r.rank LIMIT $${params.length}`, params);
    return {
      total: total.rows[0]?.n ?? 0,
      rows: rows.map(r => ({
        result: toResult(r), zoneId: r.id_zona ?? '', neighborhood: r.barrio ?? '', locality: r.localidad ?? '',
        hazardType: r.tipo_amenaza, people: r.num_personas ?? 0, latitude: r.latitud, longitude: r.longitud,
      })),
    };
  }

  async getProperty(ingestionId: string, methodId: string, propertyId: string): Promise<PropertyRecord | null> {
    const { rows } = await this.pool.query<ResultRow & { datos: RowData }>(
      `SELECT ${RESULT_COLUMNS}, i.datos
         FROM risk_result r JOIN inmueble i ON i.ingesta_id = r.ingestion_id AND i.id_inmueble = r.property_id
        WHERE r.ingestion_id = $1 AND r.method_id = $2 AND r.property_id = $3 AND r.deleted_at IS NULL AND i.deleted_at IS NULL`,
      [ingestionId, methodId, propertyId]);
    const r = rows[0];
    return r ? { result: toResult(r), data: r.datos } : null;
  }

  async allResults(ingestionId: string, methodId: string): Promise<StoredRiskResult[]> {
    const { rows } = await this.pool.query<ResultRow>(
      `SELECT ${RESULT_COLUMNS} FROM risk_result r WHERE r.ingestion_id = $1 AND r.method_id = $2 AND r.deleted_at IS NULL ORDER BY r.rank`,
      [ingestionId, methodId]);
    return rows.map(toResult);
  }
}
