/**
 * Single translation point from challenge input values to the English vocabulary (NAMING.md §8).
 * Source files and columns are input data and are read as they are.
 */
const HAZARD_TYPE: Readonly<Record<string, string>> = { inundacion: "flood", deslizamiento: "landslide", incendio_forestal: "wildfire" };
const HAZARD_LEVEL: Readonly<Record<string, string>> = { baja: "low", media: "medium", alta: "high" };
const ELEMENT: Readonly<Record<string, string>> = { zona: "zone", cauce: "watercourse" };

const lookup = (table: Readonly<Record<string, string>>, v: unknown): string | null => {
  if (v === undefined || v === null || v === "") return null;
  const s = String(v).trim();
  return table[s] ?? table[s.toLowerCase()] ?? s;
};

export const hazardType = (v: unknown) => lookup(HAZARD_TYPE, v);
export const hazardLevel = (v: unknown) => lookup(HAZARD_LEVEL, v);
export const bool = (v: unknown) => v === true || v === "True" || v === "true";
export const num = (v: unknown): number | null => (v === undefined || v === null || v === "" ? null : Number(v));

/** `zonas_amenaza.geojson` feature properties -> English keys (NAMING.md §8.3). Unknown keys are kept. */
const ZONE_KEYS: Readonly<Record<string, string>> = {
  id_zona: "zoneId", nombre_zona: "zoneName", tipo_amenaza: "hazardType", fuente: "hazardSource", localidad: "locality",
  barrios: "neighborhoods", umbral_lluvia_mm_h: "rainThresholdMmH", nivel_amenaza: "hazardLevel", elemento: "element",
};

export interface GeoFeature { type?: string; geometry?: { type?: string } | null; properties?: Record<string, unknown> | null }

export function translateZoneFeature(f: GeoFeature): GeoFeature {
  const props: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(f.properties ?? {})) props[ZONE_KEYS[k] ?? k] = v;
  if ("hazardType" in props) props.hazardType = hazardType(props.hazardType);
  if ("hazardLevel" in props) props.hazardLevel = hazardLevel(props.hazardLevel);
  if ("element" in props) props.element = lookup(ELEMENT, props.element);
  if (typeof props.neighborhoods === "string") {
    props.neighborhoods = props.neighborhoods.split(/[;,|]/).map((s) => s.trim()).filter(Boolean);
  }
  return { ...f, properties: props };
}
