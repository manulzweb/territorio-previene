import { describe, expect, it } from 'vitest';
import { calibrate, components, rank } from '../../src/risk/risk-engine.js';
import { legacyRiskProfile, riskProfile, vulnerabilityBalancedRiskProfile } from '../../src/risk/risk-profile.js';
import { resultsCsv, toStored } from '../../src/risk/risk-api.mapper.js';
import { sampleInputs, sampleProperties } from './sample.js';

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

  it('rebalance changes the distribution without excluding occupied properties with up to four residents', () => {
    expect(cal.eRef).toBe(11);
    expect(cal.rRef).toBeCloseTo(0.5703589306, 9);
    const byId = new Map(inputs.map(input => [input.id_inmueble, input]));
    const summarize = (rows: typeof stored) => {
      const properties = { low: 0, medium: 0, high: 0, critical: 0 };
      const people = { ...properties };
      let smallCritical = 0;
      for (const result of rows) {
        const residents = byId.get(result.propertyId)!.num_personas;
        properties[result.level]++;
        people[result.level] += residents;
        if (result.level === 'critical' && residents > 0 && residents <= 4) smallCritical++;
      }
      return { properties, people, smallCritical };
    };
    const before = calibrate(inputs, 'sample', legacyRiskProfile);
    expect(summarize(rank(inputs, before, legacyRiskProfile).map(r => toStored(r, legacyRiskProfile)))).toEqual({
      properties: { low: 408, medium: 315, high: 121, critical: 66 },
      people: { low: 1263, medium: 1742, high: 899, critical: 656 },
      smallCritical: 0,
    });
    expect(summarize(stored)).toEqual({
      properties: { low: 189, medium: 388, high: 244, critical: 89 },
      people: { low: 768, medium: 2012, high: 1241, critical: 539 },
      smallCritical: 33,
    });
    const slope = inputs.find(input => input.tipo_amenaza === 'deslizamiento'
      && input.num_personas > 0 && input.num_personas <= 4 && input.estado_estructural === 'Malo'
      && input.adultos_mayores > 0 && stored.some(row => row.propertyId === input.id_inmueble && row.level === 'critical'));
    expect(slope).toBeDefined();
  });

  it('keeps scores and ranks from the vulnerability rebalance while changing the classification cuts', () => {
    const prior = calibrate(inputs, 'sample', vulnerabilityBalancedRiskProfile);
    const previous = rank(inputs, prior, vulnerabilityBalancedRiskProfile);
    expect(results.map(r => [r.id_inmueble, r.puntaje, r.posicion]))
      .toEqual(previous.map(r => [r.id_inmueble, r.puntaje, r.posicion]));
    expect(previous.filter(r => r.nivel === 'critico')).toHaveLength(214);
    expect(results.filter(r => r.nivel === 'critico')).toHaveLength(89);
  });

  it('bounds exposure and explains overlapping vulnerable groups separately', () => {
    const input = { ...inputs[0], num_personas: 1, menores_5: 1, adultos_mayores: 1, personas_discapacidad: 1 };
    const occupied = components(input, cal);
    const vacant = components({ ...input, num_personas: 0, menores_5: 0, adultos_mayores: 0, personas_discapacidad: 0 }, cal);
    expect(vacant.components).toMatchObject({ E: 0, VS: 0 });
    expect(occupied.components.E).toBeCloseTo(0.75 + 0.25 / 11);
    const groups = occupied.terms.VS.slice(0, 3);
    expect(groups.map(term => term.variable)).toEqual(['childrenUnder5', 'olderAdults', 'peopleWithDisability']);
    expect(groups.reduce((sum, term) => sum + term.value, 0)).toBeCloseTo(riskProfile.socialWeights.vulnerable);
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
