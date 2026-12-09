import { describe, expect, it } from 'vitest';
import { decodeCursor, encodeCursor, parsePropertyQuery, QueryError, toCollection, toDetail, variablesOf } from '../../src/risk/property.presenter.js';
import { hazardFromStored, resultsCsv, toSimulationResult, type StoredRiskResult } from '../../src/risk/risk-api.mapper.js';
import { parseSimulationRequest } from '../../src/risk/risk.service.js';
import type { ListedProperty } from '../../src/risk/risk.ports.js';

const result: StoredRiskResult = {
  propertyId: 'INM-1', revision: '1.1.0-sdd09', score: 72.5, unclippedScore: 72.5, rawScore: 0.36, referenceScore: 30,
  level: 'critical', rank: 3, components: { hazard: 0.8, physicalVulnerability: 0.7, socialVulnerability: 0.5, exposure: 1 },
  contributions: [{ variable: 'hazardLevel', component: 'hazard', contribution: 42.5 }], flags: ['imputed_data'],
};
const listed = (rank: number): ListedProperty => ({
  result: { ...result, rank }, zoneId: 'ZI-01', neighborhood: 'San Isidro', locality: 'Suroriente', hazardType: 'inundacion', people: 3,
  latitude: 10.96, longitude: -74.78,
});

describe('GET /properties query', () => {
  it('parses filters with defaults', () => {
    expect(parsePropertyQuery({})).toEqual({ limit: 100, locality: undefined, neighborhood: undefined, zoneId: undefined, hazardType: undefined, level: undefined, afterRank: undefined });
    expect(parsePropertyQuery({ zoneId: 'ZI-01', hazardType: 'flood', level: 'high', limit: '10', cursor: encodeCursor(20) }))
      .toMatchObject({ zoneId: 'ZI-01', hazardType: 'flood', level: 'high', limit: 10, afterRank: 20 });
  });
  it('rejects invalid values and Spanish names', () => {
    for (const q of [{ limit: '0' }, { limit: '1001' }, { limit: 'x' }, { level: 'alto' }, { hazardType: 'inundacion' }, { zona: 'ZI-01' }, { cursor: 'abc' }, { locality: '' }]) {
      expect(() => parsePropertyQuery(q)).toThrow(QueryError);
    }
  });
  it('round-trips the cursor', () => { expect(decodeCursor(encodeCursor(910))).toBe(910); });
});

describe('DTO mapping (contract v1.0.0)', () => {
  it('builds PropertyCollection features with [lon, lat] and English enums', () => {
    const c = toCollection([listed(1), listed(2), listed(3)], 3, 2, 'OFICIAL-1', 'synthetic_challenge');
    expect(c.features).toHaveLength(2);
    expect(c.nextCursor).toBe(encodeCursor(2));
    expect(c.features[0]).toEqual({
      type: 'Feature', geometry: { type: 'Point', coordinates: [-74.78, 10.96] },
      properties: { propertyId: 'INM-1', score: 72.5, level: 'critical', rank: 1, zoneId: 'ZI-01', neighborhood: 'San Isidro',
        locality: 'Suroriente', hazardType: 'flood', people: 3, flags: ['imputed_data'] },
    });
    expect(toCollection([listed(1)], 1, 2, 'OFICIAL-1', 'calculated').nextCursor).toBeNull();
  });

  it('maps stored hazards in both vocabularies', () => {
    expect(['inundacion', 'flood', 'deslizamiento', 'incendio_forestal', 'x'].map(hazardFromStored)).toEqual(['flood', 'flood', 'landslide', 'wildfire', null]);
  });

  it('builds PropertyDetail with variables by source column and their nature', () => {
    const data = { id_inmueble: 'INM-1', direccion_aprox: 'Calle 1', barrio: 'San Isidro', localidad: 'Suroriente', id_zona: 'ZI-01',
      tipo_amenaza: 'inundacion', nivel_amenaza: 'alta', material_predominante: 'Sin dato', material_imputado: 'True', estado_estructural: 'Bueno',
      estado_imputado: 'False', num_personas: '3', menores_5: '1', adultos_mayores: '0', personas_discapacidad: '0',
      latitud: '10.96', longitud: '-74.78', coordenada_corregida: 'True', distancia_vegetacion_m: '' };
    const d = toDetail({ result, data }, 'OFICIAL-1');
    expect(d).toMatchObject({ propertyId: 'INM-1', methodId: 'OFICIAL-1', approxAddress: 'Calle 1', hazardType: 'flood', people: 3, childrenUnder5: 1,
      components: result.components, contributions: result.contributions, flags: ['imputed_data'] });
    expect(variablesOf(data)).toEqual(expect.arrayContaining([
      { name: 'material_predominante', value: 'Sin dato', nature: 'imputed' },
      { name: 'estado_estructural', value: 'Bueno', nature: 'observed' },
      { name: 'latitud', value: '10.96', nature: 'estimated' },
    ]));
    expect(variablesOf(data).some(v => v.name === 'distancia_vegetacion_m')).toBe(false);
  });

  it('maps the simulation request and result', () => {
    expect(parseSimulationRequest({ factors: { hazard: 0.6, exposure: 0 } })).toEqual({ coef_A: 0.6, coef_E: 0 });
    expect(parseSimulationRequest(undefined)).toEqual({});
    for (const b of [{ factors: { coef_A: 0.5 } }, { factors: { hazard: -0.1 } }, { factors: { hazard: '0.5' } }, { cambios: {} }, [1]]) {
      expect(() => parseSimulationRequest(b)).toThrow();
    }
    expect(toSimulationResult({ etiqueta: 'escenario_simulado', puntajeAntes: 100, puntajeDespues: 100, puntajeSinRecorteAntes: 130,
      puntajeSinRecorteDespues: 110, nivelAntes: 'critico', nivelDespues: 'critico', bajaDeNivel: false,
      componentesDespues: { A: 1, VF: 0.5, VS: 0.4, E: 1 } })).toEqual({
      label: 'simulated_scenario', scoreBefore: 100, scoreAfter: 100, unclippedScoreBefore: 130, unclippedScoreAfter: 110,
      levelBefore: 'critical', levelAfter: 'critical', levelDrops: false,
      componentsAfter: { hazard: 1, physicalVulnerability: 0.5, socialVulnerability: 0.4, exposure: 1 } });
  });

  it('writes the CSV with Spanish levels', () => {
    expect(resultsCsv([result], 'OFICIAL-1')).toBe('id_inmueble,puntaje,nivel,posicion,puntaje_sin_recorte,method_id,revision,A,VF,VS,E,banderas\n'
      + 'INM-1,72.5,critico,3,72.5,OFICIAL-1,1.1.0-sdd09,0.8,0.7,0.5,1,imputed_data\n');
  });
});
