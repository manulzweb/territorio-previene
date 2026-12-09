import { describe, expect, it } from 'vitest';
import { calibrate, rank } from '../../src/risk/risk-engine.js';
import { resultsCsv, toStored } from '../../src/risk/risk-api.mapper.js';
import { sampleInputs, sampleProperties } from './sample.js';

/**
 * Bridge on the real pipeline output: cleaned rows -> RiskInput -> OFICIAL-1 1.1.0-sdd09.
 * Expected values are the ones codex-risk reported in docs/coordination/codex-risk.md (revision 1.1.0-sdd09),
 * which also match risk-regression.cjs. If they drift, report it: weights and cuts are a human decision.
 */
describe('pipeline output -> risk engine', () => {
  const inputs = sampleInputs();
  const cal = calibrate(inputs, 'sample');
  const results = rank(inputs, cal);
  const stored = results.map(r => toStored(r));

  it('bridges every cleaned property without dropping or duplicating', () => {
    expect(sampleProperties).toHaveLength(910);
    expect(inputs).toHaveLength(910);
    expect(new Set(inputs.map(i => i.id_inmueble)).size).toBe(910);
    expect(inputs.reduce((a, i) => a + i.num_personas, 0)).toBe(4560);
  });

  it('passes "Sin dato" through as imputed (D-020) and keeps the pipeline flags', () => {
    const imputed = inputs.filter(i => i.imputados.length > 0);
    expect(imputed).toHaveLength(37);
    for (const i of imputed) {
      expect(i.imputados.includes('material_predominante')).toBe(i.material_predominante === 'Sin dato');
      expect(i.imputados.includes('estado_estructural')).toBe(i.estado_estructural === 'Sin dato');
    }
    expect(stored.filter(r => r.flags.includes('imputed_data'))).toHaveLength(37);
    expect(stored.filter(r => r.flags.includes('new_construction_unvisited'))).toHaveLength(30);
    expect(stored.filter(r => r.flags.includes('coordinates_corrected'))).toHaveLength(3);
  });

  it('reproduces the SDD 09 calibration and distribution reported by the risk author', () => {
    expect(cal.eRef).toBe(11);
    expect(cal.rRef).toBeCloseTo(0.497484, 6);
    const count = { low: 0, medium: 0, high: 0, critical: 0 }, people = { ...count };
    const byId = new Map(inputs.map(i => [i.id_inmueble, i]));
    for (const r of stored) { count[r.level]++; people[r.level] += byId.get(r.propertyId)?.num_personas ?? 0; }
    expect(count).toEqual({ low: 408, medium: 315, high: 121, critical: 66 });
    expect(people).toEqual({ low: 1263, medium: 1742, high: 899, critical: 656 });
  });

  it('stores ranks 1..n by unclipped score and contributions that rebuild the score', () => {
    stored.forEach((r, i) => {
      expect(r.rank).toBe(i + 1);
      if (i > 0) expect(stored[i - 1].unclippedScore).toBeGreaterThanOrEqual(r.unclippedScore);
      expect(r.referenceScore + r.contributions.reduce((a, c) => a + c.contribution, 0)).toBeCloseTo(r.score, 8);
      expect(r.rawScore).toBeCloseTo(r.unclippedScore * cal.rRef / 100, 12);
    });
    const components = new Set(stored.flatMap(r => r.contributions.map(c => c.component)));
    expect(components).toEqual(new Set(['hazard', 'physicalVulnerability', 'socialVulnerability', 'exposure']));
  });

  it('writes deliverable 2 with the official header and Spanish levels', () => {
    const lines = resultsCsv(stored, cal.methodId).trimEnd().split('\n');
    expect(lines).toHaveLength(911);
    expect(lines[0].startsWith('id_inmueble,puntaje,nivel,posicion,')).toBe(true);
    expect(new Set(lines.slice(1).map(l => l.split(',')[2]))).toEqual(new Set(['bajo', 'medio', 'alto', 'critico']));
  });
});
