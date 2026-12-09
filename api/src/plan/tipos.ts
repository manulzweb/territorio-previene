/** Tipos del Intervention Engine (T06). Alineados con `PlanZona` de docs/contracts/openapi.yaml. */

export const NIVELES = ["bajo", "medio", "alto", "critico"] as const;
export type Nivel = (typeof NIVELES)[number];

/** Las cuatro medidas oficiales del reto, en el orden de evaluación de docs/sdd/10. */
export const MEDIDAS = ["reubicar", "mitigar", "vigilar_controlar", "comunicar"] as const;
export type Medida = (typeof MEDIDAS)[number];

export interface Componentes {
  A: number;
  VF: number;
  VS: number;
  E: number;
}

/** Perfil del motor de riesgo vigente (pesos, referencia y cortes). Ver BOARD.md. */
export interface PerfilRiesgo {
  methodId: string;
  w1: number;
  w2: number;
  rRef: number;
  cortes: { medio: number; alto: number; critico: number };
}

/** Un inmueble ya evaluado por el Risk Engine, con los datos que las reglas del plan necesitan. */
export interface InmuebleRiesgo {
  idInmueble: string;
  idZona: string;
  tipoAmenaza: string;
  puntaje: number;
  nivel: Nivel;
  componentes: Componentes;
  banderas: string[];
  personas: number;
  menores5: number;
  adultosMayores: number;
  personasDiscapacidad: number;
  hogares: number;
  hogaresAceptanNotificaciones: number;
  distanciaCauceM: number | null;
  distanciaVegetacionM: number | null;
  pendientePct: number | null;
  eventosPrevios: number;
  tipoOcupacion: string | null;
  estadoEstructural: string | null;
}

export interface EdicionRiesgo {
  ingestaId: string;
  perfil: PerfilRiesgo;
  inmuebles: InmuebleRiesgo[];
}

export interface Coeficientes {
  /** Multiplicador de la amenaza por obra de control (supuesto declarado). */
  A: number;
  /** Multiplicador de la vulnerabilidad física por mejoramiento estructural (supuesto declarado). */
  VF: number;
}

export interface ConfigPlan {
  planId: string;
  /** Umbrales de la regla «reubicar» (docs/sdd/10). */
  reubicar: {
    distanciaCauceMaxM: number;
    pendienteMinPct: number;
    distanciaVegetacionMaxM: number;
    eventosPreviosMin: number;
  };
  /** Proporción mínima de inmuebles críticos o altos en la zona para recomendar mitigar. */
  mitigarProporcionMin: number;
  /** Estados estructurales que justifican mejoramiento (minúsculas, sin tildes). */
  estadosMejorables: string[];
  /** Ocupaciones consideradas informales (minúsculas, sin tildes). */
  ocupacionesInformales: string[];
  coeficientes: Coeficientes;
  /** Variación relativa del análisis de sensibilidad (±20 %). */
  sensibilidad: number;
}

export type Efecto = "exposicion_cero" | "amenaza_reducida" | "vulnerabilidad_fisica_reducida";

export interface AsignacionInmueble {
  idInmueble: string;
  /** Primera medida aplicable según el orden de las reglas. */
  medidaPrincipal: Medida;
  medidas: Medida[];
  /** Reglas (R1…R4) que se cumplieron, para citarlas en la explicación. */
  reglas: string[];
  efectos: Efecto[];
}

export interface ResultadoSimulacionInmueble {
  idInmueble: string;
  puntajeAntes: number;
  nivelAntes: Nivel;
  puntajeDespues: number;
  nivelDespues: Nivel;
  bajaDeNivel: boolean;
  /** En una reubicación el riesgo físico del inmueble original persiste; solo se reduce la exposición. */
  riesgoFisicoPersiste: boolean;
}

export interface VulnerablesCriticos {
  menores5: number;
  adultosMayores: number;
  personasDiscapacidad: number;
}

export interface MetaReduccion {
  criticosAntes: number;
  criticosDespues: number;
  inmueblesQueBajan: number;
  personasQueBajan: number;
  /** Desglose: la reubicación reduce exposición; la mitigación reduce el riesgo físico. */
  inmueblesQueBajanPorMitigacion: number;
  inmueblesQueBajanPorReubicacion: number;
  personasCriticasAntes: number;
  personasCriticasDespues: number;
  vulnerablesCriticosAntes: VulnerablesCriticos;
  vulnerablesCriticosDespues: VulnerablesCriticos;
}

export interface EscenarioSensibilidad {
  etiqueta: "optimista" | "base" | "conservador";
  coeficientes: Coeficientes;
  criticosDespues: number;
  inmueblesQueBajan: number;
  personasQueBajan: number;
}

export interface ReglaAplicada {
  id: string;
  medida: Medida;
  descripcion: string;
  inmuebles: number;
  personas: number;
}

export interface LineaCosto {
  concepto: string;
  cantidad: number | null;
  unidad: string;
  costoUnitarioCop: number | null;
  subtotalCop: number | null;
  nota?: string;
}

export interface CostoZona {
  totalConocidoCop: number;
  completo: boolean;
  lineas: LineaCosto[];
  nota: string;
}

export interface InmuebleEnPlan {
  idInmueble: string;
  orden: number;
  medidaPrincipal: Medida;
  medidas: Medida[];
  reglas: string[];
  puntajeAntes: number;
  nivelAntes: Nivel;
  puntajeDespues: number;
  nivelDespues: Nivel;
  bajaDeNivel: boolean;
  riesgoFisicoPersiste: boolean;
  personas: number;
}

export interface PlanZona {
  id_zona: string;
  prioridad: number;
  indicePrioridad: number;
  medida: Medida;
  regla: string;
  reglas: ReglaAplicada[];
  inmuebles: number;
  personas: number;
  /** Inmuebles críticos o altos que entran en el índice de prioridad. */
  inmueblesAltosCriticos: number;
  proporcionAltosCriticos: number;
  meta: MetaReduccion;
  sensibilidad: EscenarioSensibilidad[];
  costo: CostoZona | null;
  /** Hogares alcanzables por comunicación (`acepta_notificaciones`). */
  hogaresComunicables: number;
  visitasTecnicas: number;
}

export interface PlanZonaDetalle extends PlanZona {
  detalle: InmuebleEnPlan[];
}

export interface ResumenPlan {
  zonas: number;
  inmuebles: number;
  personas: number;
  meta: MetaReduccion;
  sensibilidad: EscenarioSensibilidad[];
  costo: CostoZona | null;
}

export interface ResultadoPlan {
  planId: string;
  ingestaId: string;
  methodId: string;
  supuestos: { coeficientes: Coeficientes; umbrales: ConfigPlan["reubicar"]; mitigarProporcionMin: number; nota: string };
  zonas: PlanZonaDetalle[];
  resumen: ResumenPlan;
}

export interface CostoReferencia {
  intervencion: string;
  unidad: string;
  costoReferenciaCop: number;
}

/** Cantidades de obra que los datos no traen (metros, hectáreas); las aporta quien simula. */
export interface CantidadesObra {
  metrosLineales?: number;
  hectareas?: number;
}

export interface OpcionesPlan {
  coeficientes?: Partial<Coeficientes>;
  /** Limita el plan y la meta a estas zonas (la prioridad se calcula entre todas). */
  zonas?: string[];
  costos?: CostoReferencia[];
  cantidadesObra?: Record<string, CantidadesObra>;
}
