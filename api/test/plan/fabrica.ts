import { puntajeDe, nivelDe } from "../../src/plan/simulacion.js";
import type { Componentes, EdicionRiesgo, InmuebleRiesgo, PerfilRiesgo } from "../../src/plan/tipos.js";

/** Perfil de prueba con R_ref = 1 para que puntaje = 100·R_bruto y las cuentas se verifiquen a mano. */
export const PERFIL: PerfilRiesgo = { methodId: "OFICIAL-1", w1: 0.6, w2: 0.4, rRef: 1, cortes: { medio: 20, alto: 40, critico: 60 } };

export function inmueble(id: string, zona: string, c: Componentes, extra: Partial<InmuebleRiesgo> = {}): InmuebleRiesgo {
  const puntaje = puntajeDe(c, PERFIL);
  return {
    idInmueble: id, idZona: zona, tipoAmenaza: "inundacion", puntaje, nivel: nivelDe(puntaje, PERFIL), componentes: c,
    banderas: [], personas: 4, menores5: 0, adultosMayores: 0, personasDiscapacidad: 0, hogares: 1, hogaresAceptanNotificaciones: 1,
    distanciaCauceM: 100, distanciaVegetacionM: null, pendientePct: null, eventosPrevios: 0,
    tipoOcupacion: "Formal", estadoEstructural: "Bueno", ...extra,
  };
}

export function edicion(inmuebles: InmuebleRiesgo[]): EdicionRiesgo {
  return { ingestaId: "ed-1", perfil: PERFIL, inmuebles };
}

/** R_bruto 0.684 → puntaje 68.4 (crítico). Con A×0.6 y VF×0.5: 0.2808 → 28.08 (medio). */
export const CRITICO: Componentes = { A: 0.9, VF: 0.8, VS: 0.7, E: 1 };
/** 0.5·(0.6·0.5+0.4·0.5)=0.25 → 25 (medio). */
export const MEDIO: Componentes = { A: 0.5, VF: 0.5, VS: 0.5, E: 1 };
/** 0.6·(0.6·0.6+0.4·0.5)=0.336 → 33.6 (medio → alto?) no: 33.6 es medio; ver ALTO. */
export const ALTO: Componentes = { A: 0.8, VF: 0.7, VS: 0.5, E: 1 }; // 0.8·(0.42+0.2)=0.496 → 49.6 alto
export const BAJO: Componentes = { A: 0.2, VF: 0.3, VS: 0.3, E: 0.5 }; // 0.2·(0.18+0.12)·0.5=0.03 → 3 bajo
