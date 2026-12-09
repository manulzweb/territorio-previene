/**
 * Bridge: cleaned pipeline row (`property.data` / `household.data` jsonb) -> pure engine `RiskInput`.
 *
 * The ingestion stores the cleaned row as text values. Today the keys are the source (Spanish) column names;
 * after claude-backend's NAMING.md §8 migration they become English. Both spellings are accepted here, in this
 * single file, so the rest of the risk module never depends on which one the database holds.
 * No re-imputation happens here: "Sin dato" is passed through and flagged (D-020).
 */
import { householdScores, type HouseholdRiskInput, type ImputableField, type InputFlag, type RiskInput } from './risk-engine.js';
import { riskProfile, type RiskProfile, type Threat } from './risk-profile.js';

export type RowData = Readonly<Record<string, unknown>>;

/** [English key (NAMING.md §8.1/§8.2), source key]. */
const KEYS = {
  propertyId: ['property_id', 'id_inmueble'],
  zoneId: ['zone_id', 'id_zona'],
  hazardType: ['hazard_type', 'tipo_amenaza'],
  hazardLevel: ['hazard_level', 'nivel_amenaza'],
  mainMaterial: ['main_material', 'material_predominante'],
  structuralCondition: ['structural_condition', 'estado_estructural'],
  occupancyType: ['occupancy_type', 'tipo_ocupacion'],
  slopePct: ['slope_pct', 'pendiente_terreno_pct'],
  watercourseDistanceM: ['watercourse_distance_m', 'distancia_cauce_m'],
  vegetationDistanceM: ['vegetation_distance_m', 'distancia_vegetacion_m'],
  previousEvents: ['previous_events', 'eventos_previos'],
  hasSewerage: ['has_sewerage', 'tiene_alcantarillado'],
  hasRetainingWall: ['has_retaining_wall', 'tiene_muro_contencion'],
  people: ['people_count', 'num_personas'],
  childrenUnder5: ['children_under_5', 'menores_5'],
  olderAdults: ['older_adults', 'adultos_mayores'],
  peopleWithDisability: ['people_with_disability', 'personas_discapacidad'],
  materialImputed: ['material_imputed', 'material_imputado'],
  conditionImputed: ['condition_imputed', 'estado_imputado'],
  newConstructionUnvisited: ['new_construction_unvisited', 'construccion_nueva_sin_visita'],
  coordinatesCorrected: ['coordinates_corrected', 'coordenada_corregida'],
  neighborhood: ['neighborhood', 'barrio'],
  locality: ['locality', 'localidad'],
  approxAddress: ['approx_address', 'direccion_aprox'],
  latitude: ['latitude', 'latitud'],
  longitude: ['longitude', 'longitud'],
  sisbenGroup: ['sisben_group', 'grupo_sisben'],
  tenure: ['tenure', 'tenencia'],
} as const;
export type RowKey = keyof typeof KEYS;

/** Engine hazard value from the stored value (English after migration, source value today). */
const HAZARD: Readonly<Record<string, Threat>> = {
  flood: 'inundacion', landslide: 'deslizamiento', wildfire: 'incendio_forestal',
  inundacion: 'inundacion', deslizamiento: 'deslizamiento', incendio_forestal: 'incendio_forestal',
};
const HAZARD_LEVEL: Readonly<Record<string, keyof RiskProfile['hazard']>> = {
  low: 'baja', medium: 'media', high: 'alta', baja: 'baja', media: 'media', alta: 'alta',
};
export const UNKNOWN_VALUE = 'Sin dato';

export class RiskInputError extends Error {}

function has(data: RowData, key: RowKey): boolean {
  return KEYS[key].some(k => Object.prototype.hasOwnProperty.call(data, k));
}
export function value(data: RowData, key: RowKey): unknown {
  for (const k of KEYS[key]) if (Object.prototype.hasOwnProperty.call(data, k)) return data[k];
  return undefined;
}
export function text(data: RowData, key: RowKey): string | null {
  const v = value(data, key);
  if (v === null || v === undefined) return null;
  const s = String(v).trim();
  return s === '' ? null : s;
}
function requiredText(data: RowData, key: RowKey, id: string): string {
  const s = text(data, key);
  if (s === null) throw new RiskInputError(`${id}: falta ${KEYS[key][1]}`);
  return s;
}
function optionalNumber(data: RowData, key: RowKey, id: string): number | null {
  const s = text(data, key);
  if (s === null) return null;
  const n = Number(s);
  if (!Number.isFinite(n)) throw new RiskInputError(`${id}: ${KEYS[key][1]} no es numérico (${s})`);
  return n;
}
function requiredNumber(data: RowData, key: RowKey, id: string): number {
  const n = optionalNumber(data, key, id);
  if (n === null) throw new RiskInputError(`${id}: falta ${KEYS[key][1]}`);
  return n;
}
/** Integer counts arrive as "3" or "3.0" (pandas writes floats when the column had blanks). */
function count(data: RowData, key: RowKey, id: string): number {
  const n = requiredNumber(data, key, id);
  if (!Number.isInteger(n)) throw new RiskInputError(`${id}: ${KEYS[key][1]} no es un conteo entero (${n})`);
  return n;
}
export function bool(data: RowData, key: RowKey): boolean | null {
  const v = value(data, key);
  if (v === true || v === false) return v;
  const s = text(data, key)?.toLowerCase();
  if (s === undefined) return null;
  if (s === 'true') return true;
  if (s === 'false') return false;
  return null;
}
function oneOf<T extends string>(map: Readonly<Record<string, T>>, raw: string, label: string, id: string): T {
  const v = Object.prototype.hasOwnProperty.call(map, raw) ? map[raw] : undefined;
  if (v === undefined) throw new RiskInputError(`${id}: valor desconocido en ${label}: ${raw}`);
  return v;
}
function category<T extends Record<string, number>>(map: T, raw: string, label: string, id: string): keyof T & string {
  if (!Object.prototype.hasOwnProperty.call(map, raw)) throw new RiskInputError(`${id}: valor desconocido en ${label}: ${raw}`);
  return raw as keyof T & string; // checked above
}

/** Source column name of a key (`name` of `PropertyDetail.variables`, contract v1.0.0). */
export const sourceColumn = (key: RowKey): string => KEYS[key][1];

const IMPUTATION_FLAG = { mainMaterial: 'materialImputed', structuralCondition: 'conditionImputed' } as const;
/** A field is imputed when the pipeline flag says so; rows without the per-field flag fall back to "Sin dato". */
export function isImputed(data: RowData, field: keyof typeof IMPUTATION_FLAG): boolean {
  const flag = IMPUTATION_FLAG[field];
  return has(data, flag) ? bool(data, flag) === true : text(data, field) === UNKNOWN_VALUE;
}

export function toHouseholdInput(data: RowData, propertyId: string, p: RiskProfile = riskProfile): HouseholdRiskInput {
  return {
    num_personas: count(data, 'people', propertyId),
    grupo_sisben: category(p.sisben, requiredText(data, 'sisbenGroup', propertyId), 'grupo_sisben', propertyId),
    tenencia: category(p.tenure, requiredText(data, 'tenure', propertyId), 'tenencia', propertyId),
  };
}

/**
 * Builds the engine input for one property of an edition.
 * @param zoneEvents historical events per zone (eventos_historicos.csv); zones without events count 0.
 */
export function toRiskInput(data: RowData, households: readonly RowData[], zoneEvents: ReadonlyMap<string, number>, p: RiskProfile = riskProfile): RiskInput {
  const id = requiredText(data, 'propertyId', '(sin id)');
  const zoneId = requiredText(data, 'zoneId', id);
  const people = count(data, 'people', id);
  const imputados: ImputableField[] = [];
  if (isImputed(data, 'mainMaterial')) imputados.push('material_predominante');
  if (isImputed(data, 'structuralCondition')) imputados.push('estado_estructural');
  const banderas: InputFlag[] = [];
  if (bool(data, 'newConstructionUnvisited') === true) banderas.push('construccion_nueva_sin_visita');
  if (bool(data, 'coordinatesCorrected') === true) banderas.push('coordenada_corregida');
  let scores: Pick<RiskInput, 'sisbenScore' | 'tenureScore'>;
  try {
    scores = householdScores(households.map(h => toHouseholdInput(h, id, p)), people, p);
  } catch (e) {
    if (e instanceof RiskInputError) throw e;
    throw new RiskInputError(`${id}: ${(e as Error).message}`);
  }
  return {
    id_inmueble: id,
    id_zona: zoneId,
    tipo_amenaza: oneOf(HAZARD, requiredText(data, 'hazardType', id), 'tipo_amenaza', id),
    nivel_amenaza: oneOf(HAZARD_LEVEL, requiredText(data, 'hazardLevel', id), 'nivel_amenaza', id),
    material_predominante: category(p.material, requiredText(data, 'mainMaterial', id), 'material_predominante', id),
    estado_estructural: category(p.condition, requiredText(data, 'structuralCondition', id), 'estado_estructural', id),
    tipo_ocupacion: category(p.occupation, requiredText(data, 'occupancyType', id), 'tipo_ocupacion', id),
    pendiente_terreno_pct: requiredNumber(data, 'slopePct', id),
    distancia_cauce_m: optionalNumber(data, 'watercourseDistanceM', id),
    distancia_vegetacion_m: optionalNumber(data, 'vegetationDistanceM', id),
    eventos_previos: count(data, 'previousEvents', id),
    tiene_alcantarillado: bool(data, 'hasSewerage'),
    tiene_muro_contencion: bool(data, 'hasRetainingWall'),
    eventos_zona: zoneEvents.get(zoneId) ?? 0,
    num_personas: people,
    menores_5: count(data, 'childrenUnder5', id),
    adultos_mayores: count(data, 'olderAdults', id),
    personas_discapacidad: count(data, 'peopleWithDisability', id),
    ...scores,
    imputados,
    banderas,
  };
}

/** Events per zone from eventos_historicos.csv rows (source columns are data, NAMING.md §8: `id_zona`). */
export function countZoneEvents(rows: readonly RowData[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const r of rows) {
    const zone = text(r, 'zoneId');
    if (zone !== null) counts.set(zone, (counts.get(zone) ?? 0) + 1);
  }
  return counts;
}
