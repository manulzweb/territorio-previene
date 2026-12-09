import { Inject, Injectable } from '@nestjs/common';
import type { Pool } from 'pg';
import { PG_POOL } from '../db/db.module.js';
import { toRiskInput, type RowData } from './risk-input.mapper.js';
import type { EditionSnapshot, IngestionStatus, PublishedEditionReader } from './risk.ports.js';
import { ZoneEventsSource } from './zone-events.source.js';

/** `ingestion.status`; legacy Spanish values are still accepted. */
const STATUS: Readonly<Record<string, IngestionStatus>> = {
  borrador: 'draft', en_revision: 'in_review', publicada: 'published', reemplazada: 'replaced', rechazada: 'rejected', fallida: 'failed',
  draft: 'draft', in_review: 'in_review', published: 'published', replaced: 'replaced', rejected: 'rejected', failed: 'failed',
};

/**
 * Postgres `PublishedEditionReader` over the tables of 001 (`ingestion`, `property`, `household`). It reads the edition in one
 * REPEATABLE READ snapshot and never returns soft-deleted rows.
 */
@Injectable()
export class PgEditionReader implements PublishedEditionReader {
  constructor(@Inject(PG_POOL) private readonly pool: Pool, private readonly zoneEvents: ZoneEventsSource) {}

  async publishedIngestionId(): Promise<string | null> {
    const { rows } = await this.pool.query<{ id: string }>("SELECT id FROM ingestion WHERE status = 'published' AND deleted_at IS NULL");
    return rows[0]?.id ?? null;
  }

  async readEdition(ingestionId: string): Promise<EditionSnapshot | null> {
    const events = await this.zoneEvents.counts();
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
      const edition = await client.query<{ status: string }>('SELECT status FROM ingestion WHERE id = $1 AND deleted_at IS NULL', [ingestionId]);
      const row = edition.rows[0];
      if (!row) { await client.query('COMMIT'); return null; }
      const properties = await client.query<{ property_id: string; data: RowData }>(
        'SELECT property_id, data FROM property WHERE ingestion_id = $1 AND deleted_at IS NULL ORDER BY property_id', [ingestionId]);
      const households = await client.query<{ property_id: string; data: RowData }>(
        'SELECT property_id, data FROM household WHERE ingestion_id = $1 AND deleted_at IS NULL ORDER BY household_id', [ingestionId]);
      await client.query('COMMIT');
      const byProperty = new Map<string, RowData[]>();
      for (const h of households.rows) {
        const list = byProperty.get(h.property_id);
        if (list) list.push(h.data); else byProperty.set(h.property_id, [h.data]);
      }
      return {
        ingestionId,
        status: STATUS[row.status] ?? 'failed',
        properties: properties.rows.map(p => toRiskInput(p.data, byProperty.get(p.property_id) ?? [], events)),
      };
    } catch (e) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw e;
    } finally {
      client.release();
    }
  }
}
