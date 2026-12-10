/**
 * Motor de riesgo OFICIAL-1 (docs/sdd/09-risk-engine.md). Funciones puras y deterministas, sin I/O.
 *
 *   R_bruto = A × (w1·VF + w2·VS) × E               todo en [0, 1]
 *   Puntaje = min(100, 100 × R_bruto / R_ref)       R_ref = P99 del R_bruto de la edición
 *
 * El orden de priorización usa el puntaje SIN recortar, para que los inmuebles por encima de R_ref
 * no empaten en 100 (hallazgo F-01 de la auditoría). Los escenarios también comparan sin recortar (F-02).
 */
import { riskProfile, type Level, type Threat, type RiskProfile } from './risk-profile';

export type ImputableField = 'material_predominante' | 'estado_estructural';
export type InputFlag = 'construccion_nueva_sin_visita' | 'coordenada_corregida';
export type Flag = 'dato_imputado' | InputFlag;

export interface RiskInput {
  id_inmueble: string; id_zona: string; tipo_amenaza: Threat;
  nivel_amenaza: keyof RiskProfile['hazard'];
  /** "Sin dato" es válido (D-020): vale 0.6 y debe venir también en `imputados`. */
  material_predominante: keyof RiskProfile['material'];
  estado_estructural: keyof RiskProfile['condition'];
  tipo_ocupacion: keyof RiskProfile['occupation'];
  pendiente_terreno_pct: number;
  /** Obligatoria en inundación. */
  distancia_cauce_m: number | null;
  /** Obligatoria en incendio forestal. */
  distancia_vegetacion_m: number | null;
  eventos_previos: number;
  /** Obligatoria en inundación. */
  tiene_alcantarillado: boolean | null;
  /** Obligatoria en deslizamiento. */
  tiene_muro_contencion: boolean | null;
  /** Eventos históricos registrados en la zona del inmueble (eventos_historicos.csv). */
  eventos_zona: number;
  num_personas: number; menores_5: number; adultos_mayores: number; personas_discapacidad: number;
  /** Promedio de los hogares del inmueble, calculado con `householdScores` sobre la misma edición. */
  sisbenScore: number; tenureScore: number;
  imputados: readonly ImputableField[];
  banderas: readonly InputFlag[];
}

export interface HouseholdRiskInput { num_personas: number; grupo_sisben: keyof RiskProfile['sisben']; tenencia: keyof RiskProfile['tenure'] }

/** SISBÉN y tenencia: promedio simple de los hogares del inmueble (SDD 09). Valida que las personas cuadren. */
export function householdScores(households: readonly HouseholdRiskInput[], expectedPeople: number, p: RiskProfile = riskProfile): Pick<RiskInput, 'sisbenScore' | 'tenureScore'> {
  let people = 0, sisben = 0, tenure = 0;
  for (const h of households) {
    const n = count(h.num_personas, 'personas del hogar');
    people += n;
    sisben += mapped(p.sisben, h.grupo_sisben, 'grupo_sisben');
    tenure += mapped(p.tenure, h.tenencia, 'tenencia');
  }
  if (people !== expectedPeople) throw new Error('Las personas de los hogares no suman las del inmueble');
  if (households.length === 0) return { sisbenScore: 0, tenureScore: 0 };
  return { sisbenScore: sisben / households.length, tenureScore: tenure / households.length };
}

export type Component = 'A' | 'VF' | 'VS' | 'E';
export interface Components { A: number; VF: number; VS: number; E: number }
export interface Factor { variable: string; componente: Component; aporte: number }
export interface RiskResult {
  id_inmueble: string;
  /** 0–100, recortado. Es el que se muestra y el que define el nivel. */
  puntaje: number;
  /** 100·R_bruto/R_ref sin recortar; define el orden. */
  puntajeSinRecorte: number;
  nivel: Level; posicion: number; methodId: string; revision: string;
  componentes: Components;
  /** Puntaje sin recortar del inmueble promedio de la misma amenaza (punto de partida de la explicación). */
  puntajeReferencia: number;
  /**
   * Shapley exacto frente al inmueble promedio de su amenaza. Positivo = la variable sube el puntaje.
   * puntajeReferencia + Σ aportes = puntaje (si el puntaje se recortó a 100, los aportes se escalan).
   */
  aportes: Factor[];
  banderas: Flag[];
  imputados: ImputableField[];
}
/** Parámetros que dependen de la cohorte (edición publicada). Una simulación reutiliza los de su edición. */
export interface Calibration {
  methodId: string; revision: string; edicionId: string; count: number; rRef: number; eRef: number; maxEventosZona: number;
  /** Inmueble de referencia para la explicación: promedio de cada término entre los inmuebles de la misma amenaza. */
  referencia: Partial<Record<Threat, Record<Component, Record<string, number>>>>;
}
export interface Changes { coef_A?: number; coef_VF?: number; coef_VS?: number; coef_E?: number }
export interface Simulation {
  etiqueta: 'escenario_simulado';
  puntajeAntes: number; puntajeDespues: number;
  puntajeSinRecorteAntes: number; puntajeSinRecorteDespues: number;
  nivelAntes: Level; nivelDespues: Level; bajaDeNivel: boolean;
  componentesDespues: Components;
}
/** Lo que necesita el plan (claude-plan) para recalcular sin derivar nada (petición abierta en BOARD). */
export interface ProfileSnapshot { methodId: string; revision: string; edicionId: string; w1: number; w2: number; rRef: number; eRef: number; maxEventosZona: number; cortes: { medio: number; alto: number; critico: number } }

type Context = Pick<Calibration, 'eRef' | 'maxEventosZona'>;
const COMPONENTS: readonly Component[] = ['A', 'VF', 'VS', 'E'];
interface Term { variable: string; value: number }
interface Breakdown { components: Components; terms: Record<Component, Term[]> }

const THREATS: readonly Threat[] = ['inundacion', 'deslizamiento', 'incendio_forestal'];
const LEVEL_ORDER: readonly Level[] = ['bajo', 'medio', 'alto', 'critico'];

function nonnegative(value: number, label: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) throw new Error(`Valor inválido: ${label}`);
  return value;
}
function count(value: number, label: string): number {
  if (!Number.isInteger(nonnegative(value, label))) throw new Error(`Conteo inválido: ${label}`);
  return value;
}
function unit(value: number, label: string): number {
  if (nonnegative(value, label) > 1) throw new Error(`Fuera de rango [0,1]: ${label}`);
  return value;
}
const clamp01 = (x: number): number => Math.min(1, Math.max(0, x));
function mapped<T extends string>(map: Readonly<Record<T, number>>, key: T, name: string): number {
  if (typeof key !== 'string' || !Object.prototype.hasOwnProperty.call(map, key)) throw new Error(`Categoría desconocida en ${name}: ${String(key)}`);
  return unit(map[key], name);
}
function required<T>(value: T | null | undefined, name: string): T {
  if (value === null || value === undefined) throw new Error(`Falta ${name}, obligatorio para esta amenaza`);
  return value;
}
const sum = (terms: readonly Term[]): number => terms.reduce((a, t) => a + t.value, 0);

export function components(input: RiskInput, ctx: Context, p: RiskProfile = riskProfile): Breakdown {
  if (!input.id_inmueble || !input.id_zona || !THREATS.includes(input.tipo_amenaza)) throw new Error('Identificador o tipo de amenaza inválido');
  const n = count(input.num_personas, 'num_personas');
  const share = (v: number, k: string): number => { if (count(v, k) > n) throw new Error(`Conteo mayor que personas: ${k}`); return v; };
  const vulnerableGroups = [
    { variable: 'childrenUnder5', count: share(input.menores_5, 'menores_5') },
    { variable: 'olderAdults', count: share(input.adultos_mayores, 'adultos_mayores') },
    { variable: 'peopleWithDisability', count: share(input.personas_discapacidad, 'personas_discapacidad') },
  ];
  const vulnerable = vulnerableGroups.reduce((total, group) => total + group.count, 0);
  nonnegative(input.pendiente_terreno_pct, 'pendiente_terreno_pct'); // se valida aunque solo deslizamiento la use
  if (input.distancia_cauce_m !== null) nonnegative(input.distancia_cauce_m, 'distancia_cauce_m');
  if (input.distancia_vegetacion_m !== null) nonnegative(input.distancia_vegetacion_m, 'distancia_vegetacion_m');
  const imputados = new Set<string>(input.imputados);
  if ((input.material_predominante === 'Sin dato') !== imputados.has('material_predominante')) throw new Error('material "Sin dato" e imputados no coinciden');
  if ((input.estado_estructural === 'Sin dato') !== imputados.has('estado_estructural')) throw new Error('estado "Sin dato" e imputados no coinciden');

  // A · Amenaza
  const hw = p.hazardWeights, sp = p.specific;
  let specificVar: string, specific: number;
  switch (input.tipo_amenaza) {
    case 'inundacion': specificVar = 'distancia_cauce_m'; specific = 1 - nonnegative(required(input.distancia_cauce_m, 'distancia_cauce_m'), 'distancia_cauce_m') / sp.waterDistanceM; break;
    case 'deslizamiento': specificVar = 'pendiente_terreno_pct'; specific = nonnegative(input.pendiente_terreno_pct, 'pendiente_terreno_pct') / sp.slopePct; break;
    case 'incendio_forestal': specificVar = 'distancia_vegetacion_m'; specific = 1 - nonnegative(required(input.distancia_vegetacion_m, 'distancia_vegetacion_m'), 'distancia_vegetacion_m') / sp.vegetationDistanceM; break;
  }
  const history = ctx.maxEventosZona === 0 ? 0 : clamp01(nonnegative(input.eventos_zona, 'eventos_zona') / ctx.maxEventosZona);
  const A: Term[] = [
    { variable: 'nivel_amenaza', value: hw.nivel * mapped(p.hazard, input.nivel_amenaza, 'nivel_amenaza') },
    { variable: specificVar, value: hw.especifica * clamp01(specific) },
    { variable: 'historial_zona', value: hw.historial * history },
  ];

  // VF · Vulnerabilidad física
  const pw = p.physicalWeights;
  const noWorks = input.tipo_amenaza === 'inundacion' ? (required(input.tiene_alcantarillado, 'tiene_alcantarillado') ? 0 : 1)
    : input.tipo_amenaza === 'deslizamiento' ? (required(input.tiene_muro_contencion, 'tiene_muro_contencion') ? 0 : 1)
    : p.noWorksFire;
  const VF: Term[] = [
    { variable: 'material_predominante', value: pw.material * mapped(p.material, input.material_predominante, 'material_predominante') },
    { variable: 'estado_estructural', value: pw.condition * mapped(p.condition, input.estado_estructural, 'estado_estructural') },
    { variable: 'tipo_ocupacion', value: pw.occupation * mapped(p.occupation, input.tipo_ocupacion, 'tipo_ocupacion') },
    { variable: 'eventos_previos', value: pw.events * Math.min(1, nonnegative(input.eventos_previos, 'eventos_previos') / p.previousEventsSaturation) },
    { variable: input.tipo_amenaza === 'inundacion' ? 'sin_alcantarillado' : input.tipo_amenaza === 'deslizamiento' ? 'sin_muro_contencion' : 'sin_obra', value: pw.noWorks * noWorks },
  ];

  // VS · Vulnerabilidad social (sin personas no hay vulnerabilidad social que medir)
  const sw = p.socialWeights;
  // Counts may overlap. Allocate the capped total proportionally across the three terms.
  const denominator = Math.max(n, vulnerable, 1);
  const vulnerableTerms = p.splitVulnerableContributions
    ? vulnerableGroups.map(group => ({ variable: group.variable, value: sw.vulnerable * group.count / denominator }))
    : [{ variable: 'poblacion_vulnerable', value: sw.vulnerable * vulnerable / denominator }];
  const VS: Term[] = [
    ...vulnerableTerms,
    { variable: 'grupo_sisben', value: n === 0 ? 0 : sw.sisben * unit(input.sisbenScore, 'sisbenScore') },
    { variable: 'tenencia', value: n === 0 ? 0 : sw.tenure * unit(input.tenureScore, 'tenureScore') },
  ];

  // E · Exposición
  const populationShare = ctx.eRef === 0 ? 1 : Math.min(1, n / ctx.eRef);
  const floor = p.scale.occupiedExposureFloor;
  const exposure = n === 0 ? 0 : floor + (1 - floor) * populationShare;
  const E: Term[] = [{ variable: 'num_personas', value: exposure }];

  return { components: { A: sum(A), VF: sum(VF), VS: sum(VS), E: sum(E) }, terms: { A, VF, VS, E } };
}

export function raw(c: Components, p: RiskProfile = riskProfile): number {
  return c.A * (p.weights.VF * c.VF + p.weights.VS * c.VS) * c.E;
}

export function quantile(values: readonly number[], q: number): number {
  if (values.length === 0 || !Number.isFinite(q) || q < 0 || q > 1) throw new Error('Muestra o percentil inválido');
  const a = values.map(v => nonnegative(v, 'valor del percentil')).sort((x, y) => x - y);
  const i = (a.length - 1) * q, lo = Math.floor(i), hi = Math.ceil(i);
  const low = a[lo] ?? 0, high = a[hi] ?? low;
  return low + (high - low) * (i - lo);
}

function context(inputs: readonly RiskInput[], p: RiskProfile): Context {
  return {
    eRef: quantile(inputs.map(i => count(i.num_personas, 'num_personas')), p.scale.exposurePercentile),
    maxEventosZona: inputs.reduce((m, i) => Math.max(m, nonnegative(i.eventos_zona, 'eventos_zona')), 0),
  };
}

export function calibrate(inputs: readonly RiskInput[], edicionId: string, p: RiskProfile = riskProfile): Calibration {
  if (!edicionId || inputs.length === 0 || new Set(inputs.map(i => i.id_inmueble)).size !== inputs.length) throw new Error('Edición inválida o inmuebles duplicados');
  const ctx = context(inputs, p);
  // Orden canónico por id: las sumas de punto flotante no dependen del orden de llegada de la cohorte.
  const breakdowns = [...inputs].sort((x, y) => x.id_inmueble.localeCompare(y.id_inmueble, 'en')).map(i => ({ threat: i.tipo_amenaza, b: components(i, ctx, p) }));
  const rRef = quantile(breakdowns.map(x => raw(x.b.components, p)), p.scale.percentile);
  const referencia: Calibration['referencia'] = {};
  for (const t of THREATS) {
    const group = breakdowns.filter(x => x.threat === t);
    if (group.length === 0) continue;
    const ref = { A: {}, VF: {}, VS: {}, E: {} } as Record<Component, Record<string, number>>;
    for (const c of COMPONENTS) for (const { b } of group) for (const term of b.terms[c]) ref[c][term.variable] = (ref[c][term.variable] ?? 0) + term.value / group.length;
    referencia[t] = ref;
  }
  return { methodId: p.id, revision: p.revision, edicionId, count: inputs.length, rRef, ...ctx, referencia };
}

export function profileSnapshot(cal: Calibration, p: RiskProfile = riskProfile): ProfileSnapshot {
  check(cal, p);
  return { methodId: cal.methodId, revision: cal.revision, edicionId: cal.edicionId, w1: p.weights.VF, w2: p.weights.VS, rRef: cal.rRef, eRef: cal.eRef, maxEventosZona: cal.maxEventosZona, cortes: { ...p.thresholds } };
}

function check(cal: Calibration, p: RiskProfile): void {
  if (cal.methodId !== p.id || cal.revision !== p.revision || !cal.edicionId) throw new Error('La calibración no corresponde al perfil');
  nonnegative(cal.rRef, 'rRef'); nonnegative(cal.eRef, 'eRef'); nonnegative(cal.maxEventosZona, 'maxEventosZona');
}

/** 100·R_bruto/R_ref sin recortar. */
function unclipped(r: number, cal: Calibration, p: RiskProfile): number {
  check(cal, p);
  if (cal.rRef === 0) { if (r === 0) return 0; throw new Error('R_ref = 0: no se puede escalar un escenario positivo'); }
  return p.scale.maxScore * r / cal.rRef;
}

export function classify(score: number, p: RiskProfile = riskProfile): Level {
  if (!Number.isFinite(score) || score < 0 || score > p.scale.maxScore) throw new Error('Puntaje inválido');
  return score >= p.thresholds.critico ? 'critico' : score >= p.thresholds.alto ? 'alto' : score >= p.thresholds.medio ? 'medio' : 'bajo';
}

/**
 * Shapley exacto de los 4 componentes (16 coaliciones) frente al inmueble de referencia de la misma amenaza:
 * v(S) = 100/R_ref · f(componentes de S reales, el resto de referencia). Como f es multilineal en los componentes
 * y cada componente es una suma de términos, cada variable aporta su diferencia por la pendiente ponderada de su componente.
 */
function explain(b: Breakdown, ref: Record<Component, Record<string, number>>, k: number, shown: number, total: number, p: RiskProfile): { base: number; aportes: Factor[] } {
  const real = b.components;
  const sumRef = (c: Component): number => b.terms[c].reduce((a, t) => a + (ref[c][t.variable] ?? 0), 0);
  const refC: Components = { A: sumRef('A'), VF: sumRef('VF'), VS: sumRef('VS'), E: sumRef('E') };
  const pick = (c: Component, i: number, mask: number): number => (mask & (1 << i) ? real[c] : refC[c]);
  const coalition = (mask: number): Components => ({
    A: pick('A', 0, mask), VF: pick('VF', 1, mask), VS: pick('VS', 2, mask), E: pick('E', 3, mask),
  });
  // Peso de Shapley con 4 jugadores: |S|!(3−|S|)!/4! = 1/4 si |S| ∈ {0,3}, 1/12 si |S| ∈ {1,2}.
  const weight = (size: number): number => (size === 0 || size === 3 ? 1 / 4 : 1 / 12);
  const marginal: Components = { A: 0, VF: 0, VS: 0, E: 0 };
  COMPONENTS.forEach((c, i) => {
    for (let mask = 0; mask < 16; mask++) {
      if (mask & (1 << i)) continue;
      const size = (mask & 1) + ((mask >> 1) & 1) + ((mask >> 2) & 1) + ((mask >> 3) & 1);
      const values = coalition(mask);
      marginal[c] += weight(size) * k * (raw({ ...values, [c]: 1 }, p) - raw({ ...values, [c]: 0 }, p));
    }
  });
  const base = k * raw(coalition(0), p);
  const ratio = total === base ? 1 : (shown - base) / (total - base); // recorte a 100
  const aportes: Factor[] = [];
  for (const c of COMPONENTS) {
    for (const t of b.terms[c]) {
      const d = t.value - (ref[c][t.variable] ?? 0);
      aportes.push({ variable: t.variable, componente: c, aporte: marginal[c] * d * ratio });
    }
  }
  return { base, aportes: aportes.sort((x, y) => y.aporte - x.aporte || x.variable.localeCompare(y.variable, 'en')) };
}

export function evaluate(input: RiskInput, cal: Calibration, p: RiskProfile = riskProfile): RiskResult {
  const b = components(input, cal, p);
  const total = unclipped(raw(b.components, p), cal, p);
  const score = Math.min(p.scale.maxScore, total);
  const ref = cal.referencia[input.tipo_amenaza];
  if (!ref) throw new Error('La calibración no tiene referencia para esta amenaza');
  const { base, aportes } = explain(b, ref, cal.rRef === 0 ? 0 : p.scale.maxScore / cal.rRef, score, total, p);
  const imputados = [...new Set(input.imputados)].sort();
  const banderas: Flag[] = [...new Set<Flag>([...(imputados.length ? ['dato_imputado' as const] : []), ...input.banderas])].sort();
  return { id_inmueble: input.id_inmueble, puntaje: score, puntajeSinRecorte: total, nivel: classify(score, p), posicion: 0, methodId: p.id, revision: p.revision, componentes: b.components, puntajeReferencia: base, aportes, banderas, imputados };
}

/** Posición 1 = mayor prioridad. Orden por puntaje sin recortar y, en empate exacto, por id_inmueble. */
export function rank(inputs: readonly RiskInput[], cal: Calibration, p: RiskProfile = riskProfile): RiskResult[] {
  if (inputs.length !== cal.count || new Set(inputs.map(i => i.id_inmueble)).size !== inputs.length) throw new Error('La cohorte no corresponde a la calibración');
  return inputs.map(i => evaluate(i, cal, p))
    .sort((a, b) => b.puntajeSinRecorte - a.puntajeSinRecorte || a.id_inmueble.localeCompare(b.id_inmueble, 'en'))
    .map((r, i) => ({ ...r, posicion: i + 1 }));
}

/** Escenario sin persistencia con la calibración de la misma edición. Medidas: obra de control baja A, mejoramiento baja VF, reubicación lleva E a 0. */
export function simulate(input: RiskInput, cal: Calibration, changes: Changes, p: RiskProfile = riskProfile): Simulation {
  const mapping = { coef_A: 'A', coef_VF: 'VF', coef_VS: 'VS', coef_E: 'E' } as const;
  for (const k of Object.keys(changes)) if (!Object.prototype.hasOwnProperty.call(mapping, k)) throw new Error(`Coeficiente desconocido: ${k}`);
  const before = evaluate(input, cal, p), c = { ...before.componentes };
  for (const k of Object.keys(mapping) as (keyof Changes)[]) { const v = changes[k]; if (v !== undefined) c[mapping[k]] *= unit(v, k); }
  const total = unclipped(raw(c, p), cal, p), after = Math.min(p.scale.maxScore, total), nivelDespues = classify(after, p);
  return {
    etiqueta: 'escenario_simulado', puntajeAntes: before.puntaje, puntajeDespues: after,
    puntajeSinRecorteAntes: before.puntajeSinRecorte, puntajeSinRecorteDespues: total,
    nivelAntes: before.nivel, nivelDespues, bajaDeNivel: LEVEL_ORDER.indexOf(nivelDespues) < LEVEL_ORDER.indexOf(before.nivel),
    componentesDespues: c,
  };
}

/** Archivo del entregable 2: id_inmueble, puntaje, nivel, posicion + columnas auxiliares. */
export function exportCsv(results: readonly RiskResult[]): string {
  const cell = (v: string | number): string => {
    if (typeof v === 'number') return String(v);
    return /[",\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
  };
  const r2 = (x: number): number => Math.round(x * 100) / 100, r4 = (x: number): number => Math.round(x * 1e4) / 1e4;
  const header = 'id_inmueble,puntaje,nivel,posicion,puntaje_sin_recorte,method_id,revision,A,VF,VS,E,aportes,banderas';
  const rows = results.map(r => [r.id_inmueble, r2(r.puntaje), r.nivel, r.posicion, r2(r.puntajeSinRecorte), r.methodId, r.revision,
    r4(r.componentes.A), r4(r.componentes.VF), r4(r.componentes.VS), r4(r.componentes.E),
    JSON.stringify(r.aportes.map(a => ({ ...a, aporte: r2(a.aporte) }))), r.banderas.join('|')].map(cell).join(','));
  return [header, ...rows].join('\n') + '\n';
}

export interface ZoneSummary { codigo: string; inmuebles: number; personas: number; niveles: Record<Level, number>; pctAltoCritico: number; nivelMaximo: Level }
/**
 * Vista pública agregada por zona: sin ids de inmuebles ni datos de hogares. Zonas con menos de
 * `minimumPublicCell` inmuebles se suprimen. El adaptador público debe impedir diferenciación por filtros.
 */
export function aggregateZones(inputs: readonly RiskInput[], results: readonly RiskResult[], p: RiskProfile = riskProfile): ZoneSummary[] {
  const byId = new Map(results.map(r => [r.id_inmueble, r]));
  if (byId.size !== inputs.length || results.length !== inputs.length || new Set(inputs.map(i => i.id_inmueble)).size !== inputs.length) throw new Error('La cohorte agregada no coincide');
  const zones = new Map<string, { inmuebles: number; personas: number; niveles: Record<Level, number> }>();
  for (const i of inputs) {
    const r = byId.get(i.id_inmueble);
    if (!r) throw new Error('Falta el resultado de un inmueble');
    const z = zones.get(i.id_zona) ?? { inmuebles: 0, personas: 0, niveles: { bajo: 0, medio: 0, alto: 0, critico: 0 } };
    z.inmuebles++; z.personas += i.num_personas; z.niveles[r.nivel]++;
    zones.set(i.id_zona, z);
  }
  return [...zones].sort(([a], [b]) => a.localeCompare(b, 'en')).filter(([, z]) => z.inmuebles >= p.minimumPublicCell)
    .map(([codigo, z]) => ({
      codigo, inmuebles: z.inmuebles, personas: z.personas, niveles: z.niveles,
      pctAltoCritico: Math.round(1000 * (z.niveles.alto + z.niveles.critico) / z.inmuebles) / 10,
      nivelMaximo: [...LEVEL_ORDER].reverse().find(k => z.niveles[k] > 0) ?? 'bajo',
    }));
}
