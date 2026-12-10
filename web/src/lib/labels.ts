import type { HazardType, Measure, Provenance, RiskLevel, Role } from './api/types';

/** Spanish UI labels for the English contract enums (the only place that translates them). */
export const LEVEL_LABEL: Record<RiskLevel, string> = {
  low: 'Bajo',
  medium: 'Medio',
  high: 'Alto',
  critical: 'Crítico',
};

export const HAZARD_LABEL: Record<HazardType, string> = {
  flood: 'Inundación',
  landslide: 'Deslizamiento',
  wildfire: 'Incendio forestal',
};

export const MEASURE_LABEL: Record<Measure, string> = {
  relocate: 'Reubicar',
  mitigate: 'Mitigar',
  monitor_control: 'Vigilar y controlar',
  communicate: 'Comunicar',
};

export const ROLE_LABEL: Record<Role, string> = {
  admin: 'Administración',
  planner: 'Prevención (planificador)',
  field: 'Equipo de campo',
  family: 'Familia',
  public: 'Consulta pública',
};

export const PROVENANCE_LABEL: Record<Provenance, string> = {
  synthetic_challenge: 'Dato sintético del reto',
  open_external: 'Dato abierto externo',
  calculated: 'Calculado por el motor',
  projected_scenario: 'Escenario proyectado',
  notification_simulation: 'Envío simulado',
};

export const COMPONENT_LABEL: Record<string, string> = {
  hazard: 'Amenaza (A)',
  physicalVulnerability: 'Vulnerabilidad física (VF)',
  socialVulnerability: 'Vulnerabilidad social (VS)',
  exposure: 'Exposición (E)',
};

export const VARIABLE_LABEL: Record<string, string> = {
  people: 'Personas en el inmueble',
  watercourseDistanceM: 'Distancia al cauce',
  structuralCondition: 'Estado estructural',
  mainMaterial: 'Material predominante',
  occupancyType: 'Tipo de ocupación',
  hazardLevel: 'Nivel de amenaza de la zona',
  noSewerage: 'Sin alcantarillado',
  childrenUnder5: 'Niñas y niños menores de 5 años',
  olderAdults: 'Personas mayores',
  peopleWithDisability: 'Personas con discapacidad',
  vulnerablePeopleShare: 'Proporción de personas vulnerables',
  tenure: 'Tenencia',
  zoneEventHistory: 'Historial de eventos de la zona',
  sisbenGroup: 'Grupo SISBÉN',
  previousEvents: 'Eventos previos en el inmueble',
  slopePct: 'Pendiente del terreno',
  vegetationDistanceM: 'Distancia a vegetación',
};

/** Source columns of the official sample (kept in Spanish by contract, NAMING.md §8). */
export const SOURCE_COLUMN_LABEL: Record<string, string> = {
  tipo_amenaza: 'Tipo de amenaza',
  nivel_amenaza: 'Nivel de amenaza',
  distancia_cauce_m: 'Distancia al cauce (m)',
  pendiente_terreno_pct: 'Pendiente del terreno (%)',
  distancia_vegetacion_m: 'Distancia a vegetación (m)',
  material_predominante: 'Material predominante',
  estado_estructural: 'Estado estructural',
  tipo_ocupacion: 'Tipo de ocupación',
  eventos_previos: 'Eventos previos',
  tiene_alcantarillado: 'Tiene alcantarillado',
  num_personas: 'Personas',
  menores_5: 'Menores de 5 años',
  adultos_mayores: 'Adultos mayores',
  personas_discapacidad: 'Personas con discapacidad',
  latitud: 'Latitud',
  longitud: 'Longitud',
};

export const FLAG_LABEL: Record<string, string> = {
  imputed_data: 'Dato imputado',
  new_construction_unvisited: 'Construcción nueva sin visita',
  coordinates_corrected: 'Coordenada corregida',
  neighborhood_normalized: 'Barrio normalizado',
};

export const NATURE_LABEL: Record<string, string> = {
  observed: 'Observado',
  estimated: 'Estimado',
  imputed: 'Imputado',
};

export const label = (map: Record<string, string>, key: string) => map[key] ?? key.replaceAll('_', ' ');
