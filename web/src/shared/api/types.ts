import type { components } from './schema';

/** Tipos de dominio: alias de los esquemas generados desde OpenAPI (sin DTOs manuales). */
type S = components['schemas'];
export type Nivel = S['Nivel'];
export type Rol = S['Rol'];
export type Sesion = S['Sesion'];
export type Config = S['Config'];
export type InmuebleProps = S['InmuebleProps'];
export type InmuebleCollection = S['InmuebleCollection'];
export type InmuebleFicha = S['InmuebleFicha'];
export type ZonasCollection = S['ZonasCollection'];
export type PlanZona = S['PlanZona'];
export type Indicadores = S['Indicadores'];
export type SimulacionPlan = S['SimulacionPlanResultado'];
export type SimulacionInmueble = S['SimulacionInmuebleResultado'];
export type PublicoAgregados = S['PublicoAgregados'];
export type AdminKpis = S['AdminKpis'];
export type Visita = S['Visita'];
export type CapaPuntos = S['CapaPuntos'];
export type ConteoNivel = S['ConteoNivel'];
export type Procedencia = S['Procedencia'];
export type Amenaza = S['Amenaza'];
export type InmuebleFeature = InmuebleCollection['features'][number];
export type AlertaLluvia = S['AlertaLluvia'];
export type Notificacion = S['Notificacion'];
export type FamiliaFicha = S['FamiliaFicha'];
export type MetaReduccion = S['MetaReduccion'];
