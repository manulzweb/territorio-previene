import type {
  AsignacionInmueble, Coeficientes, Componentes, EdicionRiesgo, Efecto, InmuebleRiesgo, Nivel, PerfilRiesgo,
  ResultadoSimulacionInmueble,
} from "./tipos.js";

/** Misma fórmula que OFICIAL-1 (docs/sdd/09): Puntaje = min(100, 100·A·(w1·VF+w2·VS)·E / R_ref). */
export function puntajeDe(c: Componentes, p: PerfilRiesgo): number {
  const bruto = c.A * (p.w1 * c.VF + p.w2 * c.VS) * c.E;
  return Math.min(100, (100 * bruto) / p.rRef);
}

export function nivelDe(puntaje: number, p: PerfilRiesgo): Nivel {
  if (puntaje >= p.cortes.critico) return "critico";
  if (puntaje >= p.cortes.alto) return "alto";
  if (puntaje >= p.cortes.medio) return "medio";
  return "bajo";
}

/** Aplica los efectos de las medidas a los componentes (D-010: vigilar y comunicar no los tocan). */
export function aplicarEfectos(c: Componentes, efectos: Efecto[], coef: Coeficientes): Componentes {
  const r = { ...c };
  if (efectos.includes("exposicion_cero")) r.E = 0;
  if (efectos.includes("amenaza_reducida")) r.A = c.A * coef.A;
  if (efectos.includes("vulnerabilidad_fisica_reducida")) r.VF = c.VF * coef.VF;
  return r;
}

export function simularInmueble(
  i: InmuebleRiesgo,
  asignacion: AsignacionInmueble | undefined,
  perfil: PerfilRiesgo,
  coef: Coeficientes,
): ResultadoSimulacionInmueble {
  const efectos = asignacion?.efectos ?? [];
  if (efectos.length === 0) {
    // Sin cambio físico: se conserva el resultado oficial del Risk Engine, sin recalcular.
    return {
      idInmueble: i.idInmueble, puntajeAntes: i.puntaje, nivelAntes: i.nivel,
      puntajeDespues: i.puntaje, nivelDespues: i.nivel, bajaDeNivel: false, riesgoFisicoPersiste: false,
    };
  }
  const puntajeDespues = puntajeDe(aplicarEfectos(i.componentes, efectos, coef), perfil);
  const nivelDespues = nivelDe(puntajeDespues, perfil);
  return {
    idInmueble: i.idInmueble,
    puntajeAntes: i.puntaje,
    nivelAntes: i.nivel,
    puntajeDespues,
    nivelDespues,
    bajaDeNivel: i.nivel === "critico" && nivelDespues !== "critico",
    riesgoFisicoPersiste: efectos.includes("exposicion_cero"),
  };
}

/**
 * Comprueba que recalcular con los componentes guardados reproduce el puntaje y el nivel del Risk Engine.
 * Si no, el perfil que usa el plan no coincide con el del motor y la simulación no sería fiable.
 */
export function verificarConsistencia(e: EdicionRiesgo, tolerancia = 0.5): string[] {
  const problemas: string[] = [];
  for (const i of e.inmuebles) {
    const p = puntajeDe(i.componentes, e.perfil);
    if (Math.abs(p - i.puntaje) > tolerancia) {
      problemas.push(`${i.idInmueble}: guardado ${i.puntaje}, recalculado ${p.toFixed(2)}`);
    }
  }
  return problemas;
}
