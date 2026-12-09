import type { components as Wire } from './wire-schema';
import type { components as Ui } from './schema';

export type WireSchemas = Wire['schemas'];
type View = Ui['schemas'];

export const riskLevels = { low: 'bajo', medium: 'medio', high: 'alto', critical: 'critico' } as const;
export const hazardTypes = { flood: 'inundacion', landslide: 'deslizamiento', wildfire: 'incendio_forestal' } as const;
const roles = { admin: 'admin', planner: 'planificador', field: 'campo', family: 'familia', public: 'publico' } as const;
const measures = { relocate: 'reubicar', mitigate: 'mitigar', monitor_control: 'vigilar_controlar', communicate: 'comunicar' } as const;
const nature = { observed: 'observado', estimated: 'estimado', imputed: 'imputado' } as const;
const sources = {
  synthetic_challenge: 'sintetico_reto', open_external: 'abierto_externo', calculated: 'calculado',
  projected_scenario: 'escenario_proyectado', notification_simulation: 'simulacion_notificacion',
} as const;
const flags: Record<string, string> = {
  imputed_data: 'dato_imputado', new_construction_unvisited: 'construccion_nueva_sin_visita',
  coordinates_corrected: 'coordenada_corregida', neighborhood_normalized: 'barrio_normalizado',
};
const translateFlags = (values: string[]) => values.map((flag) => flags[flag] ?? flag);

export function session(data: WireSchemas['Session']): View['Sesion'] {
  return { id: data.id, email: data.email, rol: roles[data.role] ?? 'publico', idZona: data.zoneId };
}

export function config(data: WireSchemas['Config']): View['Config'] {
  return { appMode: data.appMode, edicionPublicadaId: data.publishedIngestionId, methodId: data.methodId };
}

function counts(data: WireSchemas['LevelCounts']): View['ConteoNivel'] {
  return { bajo: data.low, medio: data.medium, alto: data.high, critico: data.critical };
}

function vulnerable(data: WireSchemas['VulnerablePeople']): View['Vulnerables'] {
  return { menores5: data.childrenUnder5, adultosMayores: data.olderAdults, discapacidad: data.peopleWithDisability };
}

function target(data: WireSchemas['ReductionTarget']): View['MetaReduccion'] {
  return {
    criticosAntes: data.criticalBefore, criticosDespues: data.criticalAfter, criticosQueBajan: data.criticalLowered,
    personasQueBajan: data.peopleLowered, vulnerablesCriticoAntes: vulnerable(data.vulnerableCriticalBefore),
    vulnerablesCriticoDespues: vulnerable(data.vulnerableCriticalAfter), procedencia: 'escenario_proyectado',
  };
}

export function indicators(data: WireSchemas['Indicators']): View['Indicadores'] {
  return {
    inmueblesPorNivel: counts(data.propertiesByLevel), personasPorNivel: counts(data.peopleByLevel),
    vulnerablesEnCritico: vulnerable(data.vulnerableInCritical), procedencia: sources[data.provenance],
    metaReduccion: data.reductionTarget && target(data.reductionTarget),
  };
}

function propertyProps(data: WireSchemas['PropertyFeatureProps']): View['InmuebleProps'] {
  return {
    id_inmueble: data.propertyId, puntaje: data.score, nivel: riskLevels[data.level], posicion: data.rank,
    id_zona: data.zoneId, barrio: data.neighborhood, localidad: data.locality, tipo_amenaza: hazardTypes[data.hazardType],
    personas: data.people, banderas: translateFlags(data.flags),
  };
}

export function properties(data: WireSchemas['PropertyCollection']): View['InmuebleCollection'] {
  return { ...data, procedencia: sources[data.provenance], features: data.features.map((feature) => ({
    ...feature, properties: propertyProps(feature.properties),
  })) };
}

function components(data: WireSchemas['RiskComponents']) {
  return { A: data.hazard, VF: data.physicalVulnerability, VS: data.socialVulnerability, E: data.exposure };
}

export function property(data: WireSchemas['PropertyDetail']): View['InmuebleFicha'] {
  return { ...propertyProps(data), methodId: data.methodId, direccion_aprox: data.approxAddress,
    componentes: components(data.components), aportes: data.contributions.map(({ variable, contribution }) => ({ variable, aporte: contribution })),
    menores_5: data.childrenUnder5, adultos_mayores: data.olderAdults, personas_discapacidad: data.peopleWithDisability,
    variables: data.variables.map(({ name, value, nature: kind }) => ({ nombre: name, valor: value, naturaleza: nature[kind] })),
  };
}

export function propertySimulation(data: WireSchemas['PropertySimulationResult']): View['SimulacionInmuebleResultado'] {
  return { etiqueta: 'escenario_simulado', puntajeAntes: data.scoreBefore, puntajeDespues: data.scoreAfter,
    nivelAntes: riskLevels[data.levelBefore], nivelDespues: riskLevels[data.levelAfter],
    componentesDespues: data.componentsAfter && components(data.componentsAfter),
  };
}

const threatLevels = { low: 'baja', medium: 'media', high: 'alta' } as const;
export function zones(data: WireSchemas['ZoneCollection']) {
  // provenance is optional in ZoneCollection (OpenAPI 1.0.0).
  return { ...data, ...(data.provenance && { procedencia: sources[data.provenance] }), features: data.features.map(({ properties: p, ...feature }) => ({
    ...feature, properties: { id_zona: p.zoneId, nombre_zona: p.zoneName, tipo_amenaza: hazardTypes[p.hazardType],
      elemento: p.element === 'watercourse' ? 'cauce' : 'zona', localidad: p.locality, umbral_lluvia_mm_h: p.rainThresholdMmH,
      nivel_amenaza: p.hazardLevel ? threatLevels[p.hazardLevel] : null },
  })) };
}

export function plan(data: WireSchemas['PlanZone'][]): View['PlanZona'][] {
  return data.map((z) => ({ id_zona: z.zoneId, nombre_zona: z.zoneName, tipo_amenaza: z.hazardType && hazardTypes[z.hazardType],
    prioridad: z.priority, indicePrioridad: z.priorityIndex, medida: measures[z.measure], regla: z.rule,
    inmuebles: z.propertyCount, personas: z.peopleCount, meta: z.target && target(z.target) }));
}

export function simulation(data: WireSchemas['PlanSimulationResult']): View['SimulacionPlanResultado'] {
  if (!data.levelCountsBefore || !data.levelCountsAfter) throw new Error('La simulación no devolvió los conteos por nivel.');
  const goal = target(data.summary.target);
  return { ...goal, etiqueta: 'escenario_proyectado', antes: counts(data.levelCountsBefore), despues: counts(data.levelCountsAfter),
    supuestos: Object.entries(data.assumptions?.factors ?? {})
      .filter((entry): entry is [string, number] => typeof entry[1] === 'number')
      .map(([nombre, valor]) => ({ nombre, valor })),
    cambios: data.changes?.map(({ propertyId, levelBefore, levelAfter }) => ({ id_inmueble: propertyId,
      nivelAntes: riskLevels[levelBefore], nivelDespues: riskLevels[levelAfter] })),
  };
}

export function publicAggregates(data: WireSchemas['PublicAggregates']): View['PublicoAgregados'] {
  return { nivelTerritorial: data.territorialLevel === 'zone' ? 'zona' : 'barrio', procedencia: sources[data.provenance],
    unidades: data.units.map((u) => ({ codigo: u.code, nombre: u.name, nivel: riskLevels[u.level], inmuebles: u.propertyCount,
      geometria: u.geometry, recomendaciones: u.recommendations, alertaActiva: u.activeAlert })),
  };
}

export function alerts(data: WireSchemas['RainAlert'][]): View['AlertaLluvia'][] {
  return data.map((a) => ({ id_zona: a.zoneId, nombre_zona: a.zoneName, id_estacion: a.stationId, umbral_mm_h: a.thresholdMmH,
    pico_mm_h: a.peakMmH, fechaPico: a.peakAt, superaciones: a.exceedances, activa: a.active, procedencia: sources[a.provenance] }));
}

const notificationStatus = { draft: 'borrador', approved: 'aprobada', sent_simulated: 'enviada_simulada', failed: 'fallida' } as const;
export function notification(data: WireSchemas['Notification']): View['Notificacion'] {
  return { id: data.id, id_zona: data.zoneId, nombre_zona: data.zoneName, canal: data.channel,
    tipo: data.type === 'zone_alert' ? 'alerta_zona' : 'mensaje_hogares', mensaje: data.message, estado: notificationStatus[data.status],
    hogaresTotal: data.householdsTotal, hogaresElegibles: data.householdsEligible, creadaEn: data.createdAt,
    aprobadaEn: data.approvedAt, procedencia: sources[data.provenance] };
}

export function family(data: WireSchemas['FamilyProfile']): View['FamiliaFicha'] {
  return { nivel: riskLevels[data.level], queHacer: data.whatToDo, barrio: data.neighborhood, nombre_zona: data.zoneName,
    tipo_amenaza: hazardTypes[data.hazardType], aceptaNotificaciones: data.consents.some(({ accepted }) => accepted),
    consentimientos: data.consents.map(({ channel, accepted }) => ({ canal: channel, acepta: accepted })),
    actualizadaEn: data.updatedAt, procedencia: sources[data.provenance] };
}

export function kpis(data: WireSchemas['AdminKpis']): View['AdminKpis'] {
  const q = data.quality?.summary;
  const stages = data.quality?.steps;
  return { calidad: { resumen: q && { inmuebles_recibidos: q.propertiesReceived, inmuebles_validos: q.propertiesValid,
    duplicados: q.duplicates, coordenadas_corregidas: q.coordinatesCorrected, barrios_normalizados: q.neighborhoodsNormalized,
    vacios_tratados: q.blanksHandled, construcciones_2026: q.newConstructions2026,
    construcciones_2026_sin_visita: q.newConstructions2026Unvisited },
  pasos: stages?.map((s) => ({ paso: s.step, nombre: s.name, regla: s.rule, afectados: s.affected, filas_despues: s.rowsAfter })) },
  edicion: data.edition ? { id: data.edition.id, estado: data.edition.status === 'published' ? 'publicada' : data.edition.status,
    ultimaCarga: data.edition.lastUploadAt, methodId: data.edition.methodId ?? undefined } : {},
  pendiente: data.pending ? { id: data.pending.id, estado: 'en_revision', creadaEn: data.pending.createdAt } : null,
  inmueblesPorNivel: data.propertiesByLevel ? counts(data.propertiesByLevel) : undefined,
  imputadosPct: data.imputedPct ?? undefined };
}

export function ingestionErrors(data: WireSchemas['IngestionErrors']) {
  return { registros: data.records.map((r) => ({ id: r.id, tabla: r.table === 'properties' ? 'inmuebles' : 'hogares',
    problema: r.problem, campos: r.fields })) };
}

export function pointLayer(data: WireSchemas['PointLayer']): View['CapaPuntos'] {
  return { ...data, procedencia: sources[data.provenance], features: data.features.map((f) => ({ ...f,
    properties: { ...f.properties, id_estacion: f.properties.stationId, nombre: f.properties.name,
      id_evento: f.properties.eventId, tipo_evento: f.properties.eventType, fecha: f.properties.date,
      id_zona: f.properties.zoneId, barrio: f.properties.neighborhood, lluvia_mm_24h: f.properties.rainMm24h },
  })) };
}

export function visits(data: WireSchemas['Visit'][]): View['Visita'][] {
  return data.map((v) => ({ id: v.id, id_inmueble: v.propertyId, estado: v.status === 'done' ? 'realizada' : 'pendiente',
    prioridad: v.priority, motivo: v.reason, nivel: v.level && riskLevels[v.level], barrio: v.neighborhood,
    direccion_aprox: v.approxAddress, lon: v.lon, lat: v.lat }));
}
