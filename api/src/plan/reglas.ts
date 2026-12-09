import type { AsignacionInmueble, ConfigPlan, Efecto, InmuebleRiesgo, Medida, Nivel } from "./tipos.js";
import { NIVELES } from "./tipos.js";

/** Minúsculas y sin tildes, para comparar categorías del sample («Informal», «Regular»…). */
export function normalizar(texto: string | null): string {
  return (texto ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toLowerCase();
}

export function esAtLeast(nivel: Nivel, minimo: Nivel): boolean {
  return NIVELES.indexOf(nivel) >= NIVELES.indexOf(minimo);
}

/**
 * R1: ¿la amenaza no es mitigable en el sitio? Devuelve el motivo o null.
 * Cada umbral se evalúa solo contra la variable de su amenaza (cauce → inundación, pendiente →
 * deslizamiento, vegetación → incendio); `eventos_previos` aplica a todas (decisión documentada en claude-plan.md).
 */
export function motivoNoMitigable(i: InmuebleRiesgo, cfg: ConfigPlan): string | null {
  const u = cfg.reubicar;
  if (i.tipoAmenaza === "inundacion" && i.distanciaCauceM !== null && i.distanciaCauceM <= u.distanciaCauceMaxM) {
    return `a ${i.distanciaCauceM} m del cauce (≤ ${u.distanciaCauceMaxM} m)`;
  }
  if (i.tipoAmenaza === "deslizamiento" && i.pendientePct !== null && i.pendientePct >= u.pendienteMinPct) {
    return `pendiente ${i.pendientePct} % (≥ ${u.pendienteMinPct} %)`;
  }
  if (i.tipoAmenaza === "incendio_forestal" && i.distanciaVegetacionM !== null && i.distanciaVegetacionM <= u.distanciaVegetacionMaxM) {
    return `a ${i.distanciaVegetacionM} m de la vegetación (≤ ${u.distanciaVegetacionMaxM} m)`;
  }
  if (i.eventosPrevios >= u.eventosPreviosMin) {
    return `${i.eventosPrevios} eventos previos (≥ ${u.eventosPreviosMin})`;
  }
  return null;
}

export function proporcionAltosCriticos(inmuebles: InmuebleRiesgo[]): number {
  if (inmuebles.length === 0) return 0;
  return inmuebles.filter((i) => esAtLeast(i.nivel, "alto")).length / inmuebles.length;
}

/**
 * Asigna medidas a los inmuebles de UNA zona (docs/sdd/10, «Reglas del plan»), en el orden R1→R4.
 * Solo devuelve inmuebles con al menos una medida; un inmueble de nivel bajo sin banderas no entra al plan.
 */
export function asignarMedidasZona(inmuebles: InmuebleRiesgo[], cfg: ConfigPlan): AsignacionInmueble[] {
  const zonaMitiga = proporcionAltosCriticos(inmuebles) >= cfg.mitigarProporcionMin;
  const asignaciones: AsignacionInmueble[] = [];

  for (const i of inmuebles) {
    const medidas: Medida[] = [];
    const reglas: string[] = [];
    const efectos: Efecto[] = [];

    // R1 · Reubicar
    const reubicar = i.nivel === "critico" && motivoNoMitigable(i, cfg) !== null;
    if (reubicar) {
      medidas.push("reubicar");
      reglas.push("R1");
      efectos.push("exposicion_cero");
    }

    // R2 · Mitigar (críticos/altos no reubicados, en zonas con la proporción mínima)
    const mitigar = !reubicar && zonaMitiga && esAtLeast(i.nivel, "alto");
    if (mitigar) {
      medidas.push("mitigar");
      reglas.push("R2");
      efectos.push("amenaza_reducida");
      if (cfg.estadosMejorables.includes(normalizar(i.estadoEstructural)) && !i.banderas.includes("dato_imputado")) {
        efectos.push("vulnerabilidad_fisica_reducida");
      }
    }

    // R3 · Vigilar y controlar la ocupación (no cambia el puntaje, D-010)
    const nuevaSinVisita = i.banderas.includes("construccion_nueva_sin_visita");
    const informal = cfg.ocupacionesInformales.includes(normalizar(i.tipoOcupacion)) && esAtLeast(i.nivel, "medio");
    const imputadoAlto = i.banderas.includes("dato_imputado") && esAtLeast(i.nivel, "alto");
    if (nuevaSinVisita || informal || imputadoAlto) {
      medidas.push("vigilar_controlar");
      reglas.push("R3");
    }

    // R4 · Comunicar (medio/alto/crítico sin medida física; no cambia el puntaje, D-010)
    if (!reubicar && !mitigar && esAtLeast(i.nivel, "medio")) {
      medidas.push("comunicar");
      reglas.push("R4");
    }

    if (medidas.length === 0) continue;
    asignaciones.push({ idInmueble: i.idInmueble, medidaPrincipal: medidas[0], medidas, reglas, efectos });
  }
  return asignaciones;
}
