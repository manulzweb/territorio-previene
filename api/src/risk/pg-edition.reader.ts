import { Inject, Injectable } from '@nestjs/common';
import type { Pool } from 'pg';
import { PG_POOL } from '../db/db.module.js';
import { toRiskInput, type RowData } from './risk-input.mapper.js';
import type { EditionSnapshot, IngestionStatus, PublishedEditionReader } from './risk.ports.js';
import { ZoneEventsSource } from './zone-events.source.js';

/** Status as stored today (`ingesta.estado`, Spanish) or after the NAMING.md migration (English). */
const STATUS: Readonly<Record<string, IngestionStatus>> = {
  borrador: 'draft', en_revision: 'in_review', publicada: 'published', reemplazada: 'replaced', rechazada: 'rejected', fallida: 'failed',
  draft: 'draft', in_review: 'in_review', published: 'published', replaced: 'replaced', rejected: 'rejected', failed: 'failed',
};

/**
 * Postgres `PublishedEditionReader` over the tables of 001 (`ingesta`, `inmueble`, `hogar`). It reads the edition in one
 * REPEATABLE READ snapshot and never returns soft-deleted rows.
 * TODO(claude-backend migration): rename to `ingestion`/`property`/`household`, `status`, `ingestion_id`, `property_id`, `data`.
 */
@Injectable()
export class PgEditionReader implements PublishedEditionReader {
  constructor(@Inject(PG_POOL) private readonly pool: Pool, private readonly zoneEvents: ZoneEventsSource) {}

  async publishedIngestionId(): Promise<string | null> {
    const { rows } = await this.pool.query<{ id: string }>("SELECT id FROM ingesta WHERE estado IN ('publicada','published') AND deleted_at IS NULL");
    return rows[0]?.id ?? null;
  }

  async readEdition(ingestionId: string): Promise<EditionSnapshot | null> {
    const events = await this.zoneEvents.counts();
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
      const edition = await client.query<{ estado: string }>('SELECT estado FROM ingesta WHERE id = $1 AND deleted_at IS NULL', [ingestionId]);
      const row = edition.rows[0];
      if (!row) { await client.query('COMMIT'); return null; }
      const properties = await client.query<{ id_inmueble: string; datos: RowData }>(
        'SELECT id_inmueble, datos FROM inmueble WHERE ingesta_id = $1 AND deleted_at IS NULL ORDER BY id_inmueble', [ingestionId]);
      const households = await client.query<{ id_inmueble: string; datos: RowData }>(
        'SELECT id_inmueble, datos FROM hogar WHERE ingesta_id = $1 AND deleted_at IS NULL ORDER BY id_hogar', [ingestionId]);
      await client.query('COMMIT');
      const byProperty = new Map<string, RowData[]>();
      for (const h of households.rows) {
        const list = byProperty.get(h.id_inmueble);
        if (list) list.push(h.datos); else byProperty.set(h.id_inmueble, [h.datos]);
      }
      return {
        ingestionId,
        status: STATUS[row.estado] ?? 'failed',
        properties: properties.rows.map(p => toRiskInput(p.datos, byProperty.get(p.id_inmueble) ?? [], events)),
      };
    } catch (e) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw e;
    } finally {
      client.release();
    }
  }
}
