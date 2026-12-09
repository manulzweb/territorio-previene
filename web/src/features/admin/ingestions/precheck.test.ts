import { describe, expect, it } from 'vitest';
import { parseCsv, precheckCsv, precheckZones, REQUIRED_COLUMNS } from './precheck';

const header = REQUIRED_COLUMNS.properties.join(',');
const row = (id: string, lat = '11.0', lon = '-74.8') =>
  REQUIRED_COLUMNS.properties
    .map((c) => (c === 'id_inmueble' ? id : c === 'latitud' ? lat : c === 'longitud' ? lon : 'x'))
    .join(',');

describe('parseCsv', () => {
  it('handles quotes, escaped quotes, CRLF and BOM', () => {
    expect(parseCsv('﻿a,b\r\n"x, y","say ""hi"""\r\n')).toEqual([
      ['a', 'b'],
      ['x, y', 'say "hi"'],
    ]);
  });
});

describe('precheckCsv', () => {
  it('counts rows, distinct ids and duplicates like the pipeline funnel', () => {
    const csv = [header, row('INM-1'), row('INM-2'), row('INM-2'), row('INM-3', '', '')].join('\n');
    const r = precheckCsv('properties', 'inmuebles.csv', csv);
    expect(r.rows).toBe(4);
    expect(r.distinct).toBe(3);
    expect(r.duplicateIds).toEqual(['INM-2']);
    expect(r.ok).toBe(true);
    expect(r.issues.some((i) => i.row === 4 && i.recordId === 'INM-3')).toBe(true);
  });

  it('blocks a file with missing columns', () => {
    const r = precheckCsv('households', 'hogares.csv', 'id_hogar,id_inmueble\nH-1,INM-1');
    expect(r.ok).toBe(false);
    expect(r.issues[0]?.message).toMatch(/Faltan columnas: num_personas/);
  });

  it('blocks a wrong extension', () => {
    expect(precheckCsv('properties', 'inmuebles.xlsx', [header, row('A')].join('\n')).ok).toBe(false);
  });
});

describe('precheckZones', () => {
  it('accepts a FeatureCollection with id_zona', () => {
    const fc = {
      type: 'FeatureCollection',
      features: [{ type: 'Feature', geometry: { type: 'Point' }, properties: { id_zona: 'Z1' } }],
    };
    expect(precheckZones('zonas_amenaza.geojson', JSON.stringify(fc))).toMatchObject({
      ok: true,
      rows: 1,
      distinct: 1,
    });
  });
  it('rejects invalid JSON and non FeatureCollection', () => {
    expect(precheckZones('z.geojson', '{').ok).toBe(false);
    expect(precheckZones('z.geojson', '{"type":"Feature"}').ok).toBe(false);
  });
});
