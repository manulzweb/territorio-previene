import { Injectable } from '@nestjs/common';
import { parse } from 'csv-parse/sync';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { countZoneEvents, type RowData } from './risk-input.mapper.js';

/**
 * Historical events per zone (A = 0.4·level + 0.4·specific + 0.2·history, SDD 09). The ingestion does not
 * upload `eventos_historicos.csv`, so it is read from the API context data (RISK_EVENTS_CSV, default data/).
 */
@Injectable()
export class ZoneEventsSource {
  private cache: Promise<ReadonlyMap<string, number>> | null = null;
  constructor(private readonly path: string = process.env.RISK_EVENTS_CSV ?? join(process.cwd(), 'data', 'eventos_historicos.csv')) {}

  counts(): Promise<ReadonlyMap<string, number>> {
    this.cache ??= readFile(this.path, 'utf8').then(s => countZoneEvents(parse(s, { columns: true, skip_empty_lines: true, bom: true }) as RowData[]));
    this.cache.catch(() => { this.cache = null; });
    return this.cache;
  }
}
