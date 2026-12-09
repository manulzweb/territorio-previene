/**
 * Official sample after the Data Quality Pipeline (api/pipeline, `python -m territorio.pipeline <sample> --out <dir>`).
 * fixtures/inmuebles_limpios.csv and fixtures/hogares_limpios.csv are that output, unchanged except that contact
 * columns (`canal_contacto_preferido`, `telefono_enmascarado`) were dropped from the households file.
 */
import { parse } from 'csv-parse/sync';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { countZoneEvents, toRiskInput, type RowData } from '../../src/risk/risk-input.mapper.js';
import type { RiskInput } from '../../src/risk/risk-engine.js';

const csv = (path: string): Record<string, string>[] =>
  parse(readFileSync(path, 'utf8'), { columns: true, skip_empty_lines: true, bom: true }) as Record<string, string>[];

/** Rows as the ingestion stores them in `inmueble.datos` / `hogar.datos` (csv-parse strings). */
export const sampleProperties: RowData[] = csv(join(__dirname, 'fixtures', 'inmuebles_limpios.csv'));
export const sampleHouseholds: RowData[] = csv(join(__dirname, 'fixtures', 'hogares_limpios.csv'));
export const sampleZoneEvents = countZoneEvents(csv(join(__dirname, '..', '..', 'data', 'eventos_historicos.csv')));

export function householdsByProperty(): Map<string, RowData[]> {
  const m = new Map<string, RowData[]>();
  for (const h of sampleHouseholds) {
    const id = String(h.id_inmueble);
    const list = m.get(id);
    if (list) list.push(h); else m.set(id, [h]);
  }
  return m;
}

export function sampleInputs(): RiskInput[] {
  const households = householdsByProperty();
  return sampleProperties.map(p => toRiskInput(p, households.get(String(p.id_inmueble)) ?? [], sampleZoneEvents));
}
