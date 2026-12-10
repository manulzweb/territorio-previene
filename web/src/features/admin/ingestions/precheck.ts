/**
 * Browser-side pre-check of the three challenge files before uploading them. It never replaces the Python
 * Data Quality Pipeline (the server decides): it only catches files that would fail outright (wrong columns,
 * not a GeoJSON) and previews what the pipeline will report (row count, duplicated ids, invalid coordinates).
 * File names and column names are challenge input data and stay in Spanish (NAMING.md §8).
 */

export type FileKind = 'properties' | 'households' | 'zones';

export type CheckSeverity = 'error' | 'warning';
export interface CheckIssue {
  severity: CheckSeverity;
  /** User-facing text (Spanish). */
  message: string;
  /** 1-based data row (header excluded), when the issue belongs to one row. */
  row?: number;
  /** Record id of that row, when known. */
  recordId?: string;
}

export interface FilePrecheck {
  kind: FileKind;
  fileName: string;
  rows: number;
  /** Distinct record ids (properties/households) or features (zones). */
  distinct: number;
  duplicateIds: string[];
  issues: CheckIssue[];
  ok: boolean;
}

/** Columns of the challenge data dictionary (`diccionario_de_datos.csv`). */
export const REQUIRED_COLUMNS: Record<Exclude<FileKind, 'zones'>, readonly string[]> = {
  properties: [
    'id_inmueble',
    'codigo_predial',
    'direccion_aprox',
    'barrio',
    'localidad',
    'latitud',
    'longitud',
    'id_zona',
    'tipo_amenaza',
    'fuente_amenaza',
    'nivel_amenaza',
    'distancia_cauce_m',
    'distancia_vegetacion_m',
    'pendiente_terreno_pct',
    'uso',
    'estrato',
    'tipo_ocupacion',
    'material_predominante',
    'num_pisos',
    'anio_construccion_aprox',
    'estado_estructural',
    'area_construida_m2',
    'tiene_alcantarillado',
    'tiene_muro_contencion',
    'eventos_previos',
    'fecha_ultimo_evento',
    'num_hogares',
    'num_personas',
    'menores_5',
    'adultos_mayores',
    'personas_discapacidad',
    'avaluo_catastral_cop',
    'fecha_ultima_visita',
  ],
  households: [
    'id_hogar',
    'id_inmueble',
    'num_personas',
    'menores_5',
    'adultos_mayores',
    'personas_discapacidad',
    'jefe_hogar_sexo',
    'jefe_hogar_rango_edad',
    'grupo_sisben',
    'tenencia',
    'canal_contacto_preferido',
    'telefono_enmascarado',
    'acepta_notificaciones',
  ],
};

const ID_COLUMN = { properties: 'id_inmueble', households: 'id_hogar' } as const;
/** Row-level issues listed per file; the rest are only counted. */
const MAX_LISTED = 200;

/** RFC 4180 CSV parser (quotes, escaped quotes, CRLF, BOM). Small files only (the challenge sample is < 1 MB). */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  const s = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) {
      if (c === '"' && s[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') {
      row.push(cell);
      cell = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && s[i + 1] === '\n') i++;
      row.push(cell);
      if (row.some((v) => v !== '')) rows.push(row);
      row = [];
      cell = '';
    } else cell += c;
  }
  row.push(cell);
  if (row.some((v) => v !== '')) rows.push(row);
  return rows;
}

const toNumber = (v: string | undefined) => (v === undefined || v.trim() === '' ? Number.NaN : Number(v));

const finish = (p: Omit<FilePrecheck, 'ok'>): FilePrecheck => ({
  ...p,
  ok: !p.issues.some((i) => i.severity === 'error'),
});

function push(issues: CheckIssue[], counter: { n: number }, issue: CheckIssue) {
  counter.n++;
  if (counter.n <= MAX_LISTED) issues.push(issue);
}

export function precheckCsv(kind: Exclude<FileKind, 'zones'>, fileName: string, text: string): FilePrecheck {
  const issues: CheckIssue[] = [];
  const table = parseCsv(text);
  if (!/\.csv$/i.test(fileName))
    issues.push({ severity: 'error', message: 'El archivo debe tener extensión .csv' });
  if (table.length === 0) {
    issues.push({ severity: 'error', message: 'El archivo está vacío' });
    return finish({ kind, fileName, rows: 0, distinct: 0, duplicateIds: [], issues });
  }
  const header = (table[0] ?? []).map((h) => h.trim());
  const missing = REQUIRED_COLUMNS[kind].filter((c) => !header.includes(c));
  if (missing.length) issues.push({ severity: 'error', message: `Faltan columnas: ${missing.join(', ')}` });
  const extra = header.filter((h) => h && !REQUIRED_COLUMNS[kind].includes(h));
  if (extra.length)
    issues.push({
      severity: 'warning',
      message: `Columnas no reconocidas (se ignoran): ${extra.join(', ')}`,
    });

  const col = (name: string) => header.indexOf(name);
  const idIdx = col(ID_COLUMN[kind]);
  const seen = new Map<string, number>();
  const duplicates = new Set<string>();
  const rowIssues = { n: 0 };
  const data = table.slice(1);
  data.forEach((cells, i) => {
    const row = i + 1;
    if (cells.length !== header.length) {
      push(issues, rowIssues, {
        severity: 'warning',
        row,
        message: `La fila tiene ${cells.length} columnas y el encabezado ${header.length}`,
      });
    }
    const id = idIdx >= 0 ? (cells[idIdx] ?? '').trim() : '';
    if (idIdx >= 0 && !id)
      push(issues, rowIssues, { severity: 'warning', row, message: `Fila sin ${ID_COLUMN[kind]}` });
    if (id) {
      if (seen.has(id)) duplicates.add(id);
      else seen.set(id, row);
    }
    if (kind === 'properties') {
      const lat = toNumber(cells[col('latitud')]);
      const lon = toNumber(cells[col('longitud')]);
      if (
        col('latitud') >= 0 &&
        (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180)
      ) {
        push(issues, rowIssues, {
          severity: 'warning',
          row,
          recordId: id || undefined,
          message: 'Coordenadas vacías o fuera de rango',
        });
      }
    }
  });
  if (duplicates.size) {
    issues.push({
      severity: 'warning',
      message: `${duplicates.size} ${ID_COLUMN[kind]} repetidos: el pipeline conservará un registro de cada uno`,
    });
  }
  if (rowIssues.n > MAX_LISTED) {
    issues.push({
      severity: 'warning',
      message: `Se muestran ${MAX_LISTED} de ${rowIssues.n} problemas por fila`,
    });
  }
  if (data.length === 0) issues.push({ severity: 'error', message: 'El archivo no tiene filas de datos' });
  return finish({
    kind,
    fileName,
    rows: data.length,
    distinct: seen.size,
    duplicateIds: [...duplicates],
    issues,
  });
}

export function precheckZones(fileName: string, text: string): FilePrecheck {
  const issues: CheckIssue[] = [];
  if (!/\.(geo)?json$/i.test(fileName))
    issues.push({ severity: 'error', message: 'El archivo debe ser .geojson o .json' });
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    issues.push({ severity: 'error', message: 'No es un JSON válido' });
    return finish({ kind: 'zones', fileName, rows: 0, distinct: 0, duplicateIds: [], issues });
  }
  const fc = parsed as { type?: unknown; features?: unknown };
  if (fc?.type !== 'FeatureCollection' || !Array.isArray(fc.features)) {
    issues.push({ severity: 'error', message: 'Debe ser un GeoJSON de tipo FeatureCollection' });
    return finish({ kind: 'zones', fileName, rows: 0, distinct: 0, duplicateIds: [], issues });
  }
  const features = fc.features as { geometry?: unknown; properties?: Record<string, unknown> | null }[];
  const ids = new Set<string>();
  features.forEach((f, i) => {
    if (!f?.geometry) issues.push({ severity: 'warning', row: i + 1, message: 'Elemento sin geometría' });
    const id = f?.properties?.id_zona;
    if (typeof id === 'string' && id) ids.add(id);
  });
  if (features.length === 0) issues.push({ severity: 'error', message: 'El GeoJSON no tiene elementos' });
  if (features.length > 0 && ids.size === 0)
    issues.push({ severity: 'error', message: 'Ningún elemento tiene id_zona' });
  return finish({
    kind: 'zones',
    fileName,
    rows: features.length,
    distinct: ids.size,
    duplicateIds: [],
    issues,
  });
}

export async function precheckFile(kind: FileKind, file: File): Promise<FilePrecheck> {
  const text = await file.text();
  return kind === 'zones' ? precheckZones(file.name, text) : precheckCsv(kind, file.name, text);
}

/** Guesses which challenge file this is from its name, so the admin can pick all three at once. */
export function guessKind(name: string): FileKind | null {
  const n = name.toLowerCase();
  if (n.endsWith('.geojson') || n.endsWith('.json') || n.includes('zona')) return 'zones';
  if (n.includes('hogar') || n.includes('household')) return 'households';
  if (n.includes('inmueble') || n.includes('propert') || n.includes('predio')) return 'properties';
  return null;
}
