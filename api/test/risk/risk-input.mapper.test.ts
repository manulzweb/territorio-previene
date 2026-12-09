import { describe, expect, it } from 'vitest';
import { countZoneEvents, RiskInputError, toRiskInput, type RowData } from '../../src/risk/risk-input.mapper.js';

/** One cleaned row as the ingestion stores it today (source column names, text values). */
const source: RowData = {
  id_inmueble: 'INM-1', id_zona: 'ZI-01', tipo_amenaza: 'inundacion', nivel_amenaza: 'media',
  material_predominante: 'Sin dato', estado_estructural: 'Malo', tipo_ocupacion: 'Informal',
  pendiente_terreno_pct: '7.1', distancia_cauce_m: '165.0', distancia_vegetacion_m: '', eventos_previos: '2.0',
  tiene_alcantarillado: 'True', tiene_muro_contencion: '', num_personas: '3', menores_5: '1', adultos_mayores: '0', personas_discapacidad: '0',
  material_imputado: 'True', estado_imputado: 'False', dato_imputado: 'True',
  construccion_nueva_sin_visita: 'True', coordenada_corregida: 'False',
};
const sourceHouseholds: RowData[] = [
  { id_hogar: 'H1', id_inmueble: 'INM-1', num_personas: '2', grupo_sisben: 'A', tenencia: 'Arriendo' },
  { id_hogar: 'H2', id_inmueble: 'INM-1', num_personas: '1', grupo_sisben: 'Sin encuesta', tenencia: 'Propia' },
];
/** Same row after the NAMING.md §8 migration (English keys, translated enums, JSON booleans). */
const english: RowData = {
  property_id: 'INM-1', zone_id: 'ZI-01', hazard_type: 'flood', hazard_level: 'medium',
  main_material: 'Sin dato', structural_condition: 'Malo', occupancy_type: 'Informal',
  slope_pct: '7.1', watercourse_distance_m: '165.0', vegetation_distance_m: null, previous_events: '2',
  has_sewerage: true, has_retaining_wall: null, people_count: 3, children_under_5: 1, older_adults: 0, people_with_disability: 0,
  material_imputed: true, condition_imputed: false, is_imputed: true, new_construction_unvisited: true, coordinates_corrected: false,
};
const englishHouseholds: RowData[] = [
  { household_id: 'H1', property_id: 'INM-1', people_count: 2, sisben_group: 'A', tenure: 'Arriendo' },
  { household_id: 'H2', property_id: 'INM-1', people_count: 1, sisben_group: 'Sin encuesta', tenure: 'Propia' },
];
const events = new Map([['ZI-01', 4]]);

describe('toRiskInput (pipeline row -> engine input)', () => {
  it('maps the stored row, keeps "Sin dato" as an imputed field and reads the pipeline flags', () => {
    const r = toRiskInput(source, sourceHouseholds, events);
    expect(r).toMatchObject({
      id_inmueble: 'INM-1', id_zona: 'ZI-01', tipo_amenaza: 'inundacion', nivel_amenaza: 'media',
      material_predominante: 'Sin dato', estado_estructural: 'Malo', tipo_ocupacion: 'Informal',
      pendiente_terreno_pct: 7.1, distancia_cauce_m: 165, distancia_vegetacion_m: null, eventos_previos: 2,
      tiene_alcantarillado: true, tiene_muro_contencion: null, eventos_zona: 4, num_personas: 3, menores_5: 1,
      imputados: ['material_predominante'], banderas: ['construccion_nueva_sin_visita'],
    });
    expect(r.sisbenScore).toBeCloseTo((1 + 0.6) / 2, 12);
    expect(r.tenureScore).toBeCloseTo((0.5 + 0.2) / 2, 12);
  });

  it('gives the same input for the English (migrated) row', () => {
    expect(toRiskInput(english, englishHouseholds, events)).toEqual(toRiskInput(source, sourceHouseholds, events));
  });

  it('derives imputation from "Sin dato" when the per-field flag is absent', () => {
    const { material_imputado: _m, estado_imputado: _e, ...legacy } = source;
    expect(toRiskInput(legacy, sourceHouseholds, events).imputados).toEqual(['material_predominante']);
  });

  it('defaults zone events to 0 for zones without history', () => {
    expect(toRiskInput(source, sourceHouseholds, new Map()).eventos_zona).toBe(0);
  });

  it('rejects incomplete or inconsistent rows instead of turning them into zeros', () => {
    expect(() => toRiskInput({ ...source, num_personas: '' }, sourceHouseholds, events)).toThrow(RiskInputError);
    expect(() => toRiskInput({ ...source, num_personas: '2.5' }, sourceHouseholds, events)).toThrow(/entero/);
    expect(() => toRiskInput({ ...source, tipo_amenaza: 'sismo' }, sourceHouseholds, events)).toThrow(/tipo_amenaza/);
    expect(() => toRiskInput({ ...source, material_predominante: 'Adobe' }, sourceHouseholds, events)).toThrow(/material_predominante/);
    expect(() => toRiskInput(source, sourceHouseholds.slice(0, 1), events)).toThrow(/INM-1.*hogares/);
    expect(() => toRiskInput(source, [{ ...sourceHouseholds[0], grupo_sisben: 'Z' }, sourceHouseholds[1]], events)).toThrow(/grupo_sisben/);
  });

  it('counts historical events per zone', () => {
    expect(countZoneEvents([{ id_zona: 'A' }, { id_zona: 'A' }, { id_zona: 'B' }, { id_zona: '' }])).toEqual(new Map([['A', 2], ['B', 1]]));
  });
});
