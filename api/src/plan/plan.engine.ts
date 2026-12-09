import { CONFIG_PLAN_1 } from "./config.js";
import { costearZona, sumarCostos } from "./costos.js";
import { asignarMedidasZona, esAtLeast, proporcionAltosCriticos } from "./reglas.js";
import { simularInmueble } from "./simulacion.js";
import type {
  AsignacionInmueble, Coeficientes, ConfigPlan, EdicionRiesgo, EscenarioSensibilidad, InmuebleEnPlan, InmuebleRiesgo,
  Medida, MetaReduccion, OpcionesPlan, PlanZonaDetalle, ReglaAplicada, ResultadoPlan, ResultadoSimulacionInmueble,
  VulnerablesCriticos,
} from "./tipos.js";
import { MEDIDAS } from "./tipos.js";

const CERO_VULNERABLES: VulnerablesCriticos = { menores5: 0, adultosMayores: 0, personasDiscapacidad: 0 };

export function zonasDe(e: EdicionRiesgo): string[] {
  return [...new Set(e.inmuebles.map((i) => i.idZona))].sort();
}

export function fusionarCoeficientes(base: Coeficientes, extra?: Partial<Coeficientes>): Coeficientes {
  return { A: extra?.A ?? base.A, VF: extra?.VF ?? base.VF };
}

/** Amenaza más frecuente de la zona (en el sample cada zona tiene una sola; empate: orden alfabético). */
function amenazaDominante(inmuebles: InmuebleRiesgo[]): string {
  const cuenta = new Map<string, number>();
  for (const i of inmuebles) cuenta.set(i.tipoAmenaza, (cuenta.get(i.tipoAmenaza) ?? 0) + 1);
  return [...cuenta.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] ?? "";
}

function proporcionVulnerable(i: InmuebleRiesgo): number {
  if (i.personas <= 0) return 0;
  return Math.min(1, (i.menores5 + i.adultosMayores + i.personasDiscapacidad) / i.personas);
}

/** IP = Σ puntaje(i) × (1 + proporción vulnerable(i)) sobre inmuebles altos y críticos (docs/sdd/10). */
export function indicePrioridad(inmuebles: InmuebleRiesgo[]): number {
  return inmuebles.filter((i) => esAtLeast(i.nivel, "alto")).reduce((s, i) => s + i.puntaje * (1 + proporcionVulnerable(i)), 0);
}

function sumaVulnerables(inmuebles: InmuebleRiesgo[]): VulnerablesCriticos {
  return inmuebles.reduce(
    (s, i) => ({
      menores5: s.menores5 + i.menores5,
      adultosMayores: s.adultosMayores + i.adultosMayores,
      personasDiscapacidad: s.personasDiscapacidad + i.personasDiscapacidad,
    }),
    { ...CERO_VULNERABLES },
  );
}

function sumarVulnerables(a: VulnerablesCriticos, b: VulnerablesCriticos): VulnerablesCriticos {
  return {
    menores5: a.menores5 + b.menores5,
    adultosMayores: a.adultosMayores + b.adultosMayores,
    personasDiscapacidad: a.personasDiscapacidad + b.personasDiscapacidad,
  };
}

/** Meta de reducción de una zona: críticos que bajan de nivel y las personas que los habitan. */
export function calcularMeta(inmuebles: InmuebleRiesgo[], sims: Map<string, ResultadoSimulacionInmueble>): MetaReduccion {
  const criticosAntes = inmuebles.filter((i) => i.nivel === "critico");
  const criticosDespues = inmuebles.filter((i) => sims.get(i.idInmueble)?.nivelDespues === "critico");
  const bajan = criticosAntes.filter((i) => sims.get(i.idInmueble)?.bajaDeNivel === true);
  const porReubicacion = bajan.filter((i) => sims.get(i.idInmueble)?.riesgoFisicoPersiste === true);
  return {
    criticosAntes: criticosAntes.length,
    criticosDespues: criticosDespues.length,
    inmueblesQueBajan: bajan.length,
    personasQueBajan: bajan.reduce((s, i) => s + i.personas, 0),
    inmueblesQueBajanPorMitigacion: bajan.length - porReubicacion.length,
    inmueblesQueBajanPorReubicacion: porReubicacion.length,
    personasCriticasAntes: criticosAntes.reduce((s, i) => s + i.personas, 0),
    personasCriticasDespues: criticosDespues.reduce((s, i) => s + i.personas, 0),
    vulnerablesCriticosAntes: sumaVulnerables(criticosAntes),
    vulnerablesCriticosDespues: sumaVulnerables(criticosDespues),
  };
}

export function sumarMetas(metas: MetaReduccion[]): MetaReduccion {
  const vacia: MetaReduccion = {
    criticosAntes: 0, criticosDespues: 0, inmueblesQueBajan: 0, personasQueBajan: 0,
    inmueblesQueBajanPorMitigacion: 0, inmueblesQueBajanPorReubicacion: 0, personasCriticasAntes: 0, personasCriticasDespues: 0,
    vulnerablesCriticosAntes: { ...CERO_VULNERABLES }, vulnerablesCriticosDespues: { ...CERO_VULNERABLES },
  };
  return metas.reduce<MetaReduccion>((s, m) => ({
    criticosAntes: s.criticosAntes + m.criticosAntes,
    criticosDespues: s.criticosDespues + m.criticosDespues,
    inmueblesQueBajan: s.inmueblesQueBajan + m.inmueblesQueBajan,
    personasQueBajan: s.personasQueBajan + m.personasQueBajan,
    inmueblesQueBajanPorMitigacion: s.inmueblesQueBajanPorMitigacion + m.inmueblesQueBajanPorMitigacion,
    inmueblesQueBajanPorReubicacion: s.inmueblesQueBajanPorReubicacion + m.inmueblesQueBajanPorReubicacion,
    personasCriticasAntes: s.personasCriticasAntes + m.personasCriticasAntes,
    personasCriticasDespues: s.personasCriticasDespues + m.personasCriticasDespues,
    vulnerablesCriticosAntes: sumarVulnerables(s.vulnerablesCriticosAntes, m.vulnerablesCriticosAntes),
    vulnerablesCriticosDespues: sumarVulnerables(s.vulnerablesCriticosDespues, m.vulnerablesCriticosDespues),
  }), vacia);
}

function simular(
  inmuebles: InmuebleRiesgo[], asign: Map<string, AsignacionInmueble>, e: EdicionRiesgo, coef: Coeficientes,
): Map<string, ResultadoSimulacionInmueble> {
  return new Map(inmuebles.map((i) => [i.idInmueble, simularInmueble(i, asign.get(i.idInmueble), e.perfil, coef)]));
}

function escenarios(
  inmuebles: InmuebleRiesgo[], asign: Map<string, AsignacionInmueble>, e: EdicionRiesgo, cfg: ConfigPlan,
): EscenarioSensibilidad[] {
  const s = cfg.sensibilidad;
  const c = cfg.coeficientes;
  const acotar = (x: number) => Math.min(1, Math.max(0, x));
  const variantes: Array<[EscenarioSensibilidad["etiqueta"], Coeficientes]> = [
    ["optimista", { A: acotar(c.A * (1 - s)), VF: acotar(c.VF * (1 - s)) }],
    ["base", c],
    ["conservador", { A: acotar(c.A * (1 + s)), VF: acotar(c.VF * (1 + s)) }],
  ];
  return variantes.map(([etiqueta, coeficientes]) => {
    const m = calcularMeta(inmuebles, simular(inmuebles, asign, e, coeficientes));
    return { etiqueta, coeficientes, criticosDespues: m.criticosDespues, inmueblesQueBajan: m.inmueblesQueBajan, personasQueBajan: m.personasQueBajan };
  });
}

export function sumarEscenarios(lista: EscenarioSensibilidad[][]): EscenarioSensibilidad[] {
  if (lista.length === 0) return [];
  return lista[0].map((base, idx) => ({
    ...base,
    criticosDespues: lista.reduce((s, l) => s + l[idx].criticosDespues, 0),
    inmueblesQueBajan: lista.reduce((s, l) => s + l[idx].inmueblesQueBajan, 0),
    personasQueBajan: lista.reduce((s, l) => s + l[idx].personasQueBajan, 0),
  }));
}

const NOMBRE_MEDIDA: Record<Medida, string> = {
  reubicar: "Reubicar", mitigar: "Mitigar", vigilar_controlar: "Vigilar y controlar la ocupación", comunicar: "Comunicar",
};
const ID_REGLA: Record<Medida, string> = { reubicar: "R1", mitigar: "R2", vigilar_controlar: "R3", comunicar: "R4" };

function describirRegla(medida: Medida, cfg: ConfigPlan, proporcion: number, n: number): string {
  const u = cfg.reubicar;
  const pct = (x: number) => `${(x * 100).toFixed(1)} %`;
  switch (medida) {
    case "reubicar":
      return `${NOMBRE_MEDIDA[medida]}: ${n} inmueble(s) críticos con amenaza no mitigable en el sitio (cauce ≤ ${u.distanciaCauceMaxM} m, pendiente ≥ ${u.pendienteMinPct} %, vegetación ≤ ${u.distanciaVegetacionMaxM} m o ≥ ${u.eventosPreviosMin} eventos previos). Exposición a 0; el riesgo físico del inmueble original persiste.`;
    case "mitigar":
      return `${NOMBRE_MEDIDA[medida]}: ${pct(proporcion)} de los inmuebles de la zona son críticos o altos (umbral ≥ ${pct(cfg.mitigarProporcionMin)}); obra de control (amenaza ×${cfg.coeficientes.A}) y mejoramiento estructural (vulnerabilidad física ×${cfg.coeficientes.VF}) en ${n} inmueble(s). Coeficientes: supuestos declarados.`;
    case "vigilar_controlar":
      return `${NOMBRE_MEDIDA[medida]}: ${n} inmueble(s) con construcción nueva sin visita, ocupación informal en nivel medio o más, o dato imputado en nivel alto o más. Genera visita técnica; no cambia el puntaje (D-010).`;
    case "comunicar":
      return `${NOMBRE_MEDIDA[medida]}: ${n} inmueble(s) de nivel medio o más sin medida física aplicada. Cuenta hogares alcanzables; no cambia el puntaje (D-010).`;
  }
}

/** Plan por zona: qué inmuebles, con qué medida y en qué orden, más la simulación antes/después. */
export function construirPlan(e: EdicionRiesgo, opciones: OpcionesPlan = {}, base: ConfigPlan = CONFIG_PLAN_1): ResultadoPlan {
  const cfg: ConfigPlan = { ...base, coeficientes: fusionarCoeficientes(base.coeficientes, opciones.coeficientes) };

  const porZona = new Map<string, InmuebleRiesgo[]>();
  for (const i of e.inmuebles) porZona.set(i.idZona, [...(porZona.get(i.idZona) ?? []), i]);

  const calculadas = [...porZona.entries()].map(([idZona, inmuebles]): PlanZonaDetalle & { _ip: number } => {
    const asignaciones = asignarMedidasZona(inmuebles, cfg);
    const asign = new Map(asignaciones.map((a) => [a.idInmueble, a]));
    const sims = simular(inmuebles, asign, e, cfg.coeficientes);
    const proporcion = proporcionAltosCriticos(inmuebles);
    const porId = new Map(inmuebles.map((i) => [i.idInmueble, i]));

    const reglas: ReglaAplicada[] = MEDIDAS.flatMap((m) => {
      const con = asignaciones.filter((a) => a.medidas.includes(m));
      if (con.length === 0) return [];
      return [{
        id: ID_REGLA[m], medida: m, descripcion: describirRegla(m, cfg, proporcion, con.length),
        inmuebles: con.length, personas: con.reduce((s, a) => s + (porId.get(a.idInmueble)?.personas ?? 0), 0),
      }];
    });

    // Medida principal de la zona: la que es principal en más inmuebles altos o críticos (los medios solo
    // pesan si la zona no tiene ninguno); empate: orden de las reglas.
    const altosCriticos = asignaciones.filter((a) => esAtLeast(porId.get(a.idInmueble)?.nivel ?? "bajo", "alto"));
    const baseConteo = altosCriticos.length > 0 ? altosCriticos : asignaciones;
    const principales = MEDIDAS.map((m) => ({ m, n: baseConteo.filter((a) => a.medidaPrincipal === m).length }));
    const mejor = principales.reduce((a, b) => (b.n > a.n ? b : a));
    const medida: Medida = mejor.n > 0 ? mejor.m : "comunicar"; // «toda zona» recibe al menos comunicación (docs/sdd/10)
    const reglaPrincipal = reglas.find((r) => r.medida === medida);
    const regla = reglaPrincipal
      ? `${reglaPrincipal.id} · ${reglaPrincipal.descripcion}`
      : `R4 · ${NOMBRE_MEDIDA.comunicar}: sin inmuebles que requieran medida física; se comunica la situación de la zona.`;

    const detalle: InmuebleEnPlan[] = asignaciones
      .map((a) => ({ a, i: porId.get(a.idInmueble) as InmuebleRiesgo, s: sims.get(a.idInmueble) as ResultadoSimulacionInmueble }))
      .sort((x, y) => y.i.puntaje - x.i.puntaje || y.i.personas - x.i.personas || x.i.idInmueble.localeCompare(y.i.idInmueble))
      .map(({ a, i, s }, idx) => ({
        idInmueble: i.idInmueble, orden: idx + 1, medidaPrincipal: a.medidaPrincipal, medidas: a.medidas, reglas: a.reglas,
        puntajeAntes: s.puntajeAntes, nivelAntes: s.nivelAntes, puntajeDespues: s.puntajeDespues, nivelDespues: s.nivelDespues,
        bajaDeNivel: s.bajaDeNivel, riesgoFisicoPersiste: s.riesgoFisicoPersiste, personas: i.personas,
      }));

    const comunicables = asignaciones.filter((a) => a.medidas.includes("comunicar"));
    const amenaza = amenazaDominante(inmuebles);
    return {
      id_zona: idZona, prioridad: 0, indicePrioridad: indicePrioridad(inmuebles), _ip: indicePrioridad(inmuebles),
      medida, regla, reglas,
      inmuebles: asignaciones.length,
      personas: detalle.reduce((s, d) => s + d.personas, 0),
      inmueblesAltosCriticos: inmuebles.filter((i) => esAtLeast(i.nivel, "alto")).length,
      proporcionAltosCriticos: proporcion,
      meta: calcularMeta(inmuebles, sims),
      sensibilidad: escenarios(inmuebles, asign, e, cfg),
      costo: opciones.costos ? costearZona(amenaza, asignaciones, opciones.costos, opciones.cantidadesObra?.[idZona]) : null,
      hogaresComunicables: comunicables.reduce((s, a) => s + (porId.get(a.idInmueble)?.hogaresAceptanNotificaciones ?? 0), 0),
      visitasTecnicas: asignaciones.filter((a) => a.medidas.includes("vigilar_controlar")).length,
      detalle,
    };
  });

  // Orden de intervención: IP desc; empate: más críticos, luego más personas, luego código de zona.
  calculadas.sort((a, b) => b._ip - a._ip || b.meta.criticosAntes - a.meta.criticosAntes || b.personas - a.personas || a.id_zona.localeCompare(b.id_zona));
  calculadas.forEach((z, idx) => { z.prioridad = idx + 1; });

  const filtro = opciones.zonas && opciones.zonas.length > 0 ? new Set(opciones.zonas) : null;
  const zonas: PlanZonaDetalle[] = calculadas
    .filter((z) => filtro === null || filtro.has(z.id_zona))
    .map(({ _ip, ...z }) => z);

  return {
    planId: cfg.planId,
    ingestaId: e.ingestaId,
    methodId: e.perfil.methodId,
    supuestos: {
      coeficientes: cfg.coeficientes,
      umbrales: cfg.reubicar,
      mitigarProporcionMin: cfg.mitigarProporcionMin,
      nota: "Umbrales y coeficientes son supuestos provisionales (docs/sdd/10), con sensibilidad ±20 %. Los resultados son simulaciones, no mediciones.",
    },
    zonas,
    resumen: {
      zonas: zonas.length,
      inmuebles: zonas.reduce((s, z) => s + z.inmuebles, 0),
      personas: zonas.reduce((s, z) => s + z.personas, 0),
      meta: sumarMetas(zonas.map((z) => z.meta)),
      sensibilidad: sumarEscenarios(zonas.map((z) => z.sensibilidad)),
      costo: sumarCostos(zonas.map((z) => z.costo)),
    },
  };
}
