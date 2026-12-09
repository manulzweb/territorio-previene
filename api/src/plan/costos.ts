import { parse } from "csv-parse/sync";
import { CLAVES_COSTO } from "./config.js";
import type { AsignacionInmueble, CantidadesObra, CostoReferencia, CostoZona, LineaCosto } from "./tipos.js";

export const NOTA_COSTOS =
  "Costos de referencia ficticios (costos_referencia.csv del sample), usados como supuestos de demostración; no son presupuestos.";

export function leerCostosCsv(contenido: string): CostoReferencia[] {
  const filas = parse(contenido, { columns: true, skip_empty_lines: true, trim: true, bom: true }) as Record<string, string>[];
  return filas.map((f) => ({
    intervencion: f.intervencion,
    unidad: f.unidad,
    costoReferenciaCop: Number(f.costo_referencia_cop),
  }));
}

function linea(costos: CostoReferencia[], clave: string, cantidad: number | null, nota?: string): LineaCosto {
  const ref = costos.find((c) => c.intervencion === clave);
  if (!ref || !Number.isFinite(ref.costoReferenciaCop)) {
    return { concepto: clave, cantidad, unidad: ref?.unidad ?? "", costoUnitarioCop: null, subtotalCop: null, nota: "Sin costo de referencia" };
  }
  return {
    concepto: clave,
    cantidad,
    unidad: ref.unidad,
    costoUnitarioCop: ref.costoReferenciaCop,
    subtotalCop: cantidad === null ? null : cantidad * ref.costoReferenciaCop,
    nota,
  };
}

const SIN_CANTIDAD = "Cantidad de obra no disponible en los datos: indíquela en la simulación para estimar el costo.";

/**
 * Costeo de una zona. Reubicación, mejoramiento y visitas se cuentan por inmueble; las obras en
 * ladera, cauce o franja cortafuego dependen de metros/hectáreas que el sample no trae, así que
 * quedan «sin estimar» hasta que quien simula aporte la cantidad (no se inventan).
 */
export function costearZona(
  tipoAmenaza: string,
  asignaciones: AsignacionInmueble[],
  costos: CostoReferencia[],
  obra: CantidadesObra | undefined,
): CostoZona {
  const cuenta = (m: AsignacionInmueble["medidas"][number]) => asignaciones.filter((a) => a.medidas.includes(m)).length;
  const lineas: LineaCosto[] = [];

  const reubicar = cuenta("reubicar");
  if (reubicar > 0) lineas.push(linea(costos, CLAVES_COSTO.reubicacion, reubicar, "Un costo por inmueble reubicado (una vivienda)."));

  const mejoramientos = asignaciones.filter((a) => a.efectos.includes("vulnerabilidad_fisica_reducida")).length;
  if (mejoramientos > 0) lineas.push(linea(costos, CLAVES_COSTO.mejoramiento, mejoramientos));

  if (cuenta("mitigar") > 0) {
    const m = obra?.metrosLineales ?? null;
    const nota = m === null ? SIN_CANTIDAD : undefined;
    if (tipoAmenaza === "deslizamiento") {
      lineas.push(linea(costos, CLAVES_COSTO.muro, m, nota), linea(costos, CLAVES_COSTO.drenaje, m, nota));
    } else if (tipoAmenaza === "inundacion") {
      lineas.push(linea(costos, CLAVES_COSTO.obraInundacion, m, nota), linea(costos, CLAVES_COSTO.limpiezaCauce, m, nota));
    } else if (tipoAmenaza === "incendio_forestal") {
      lineas.push(linea(costos, CLAVES_COSTO.cortafuego, obra?.hectareas ?? null, obra?.hectareas === undefined ? SIN_CANTIDAD : undefined));
    }
  }

  const visitas = cuenta("vigilar_controlar");
  if (visitas > 0) lineas.push(linea(costos, CLAVES_COSTO.visita, visitas, "Una visita técnica por inmueble vigilado."));

  return resumirLineas(lineas);
}

export function resumirLineas(lineas: LineaCosto[]): CostoZona {
  return {
    totalConocidoCop: lineas.reduce((s, l) => s + (l.subtotalCop ?? 0), 0),
    completo: lineas.every((l) => l.subtotalCop !== null),
    lineas,
    nota: NOTA_COSTOS,
  };
}

export function sumarCostos(costos: Array<CostoZona | null>): CostoZona | null {
  const validos = costos.filter((c): c is CostoZona => c !== null);
  if (validos.length === 0) return null;
  const porConcepto = new Map<string, LineaCosto>();
  for (const c of validos) {
    for (const l of c.lineas) {
      const previa = porConcepto.get(l.concepto);
      if (!previa) { porConcepto.set(l.concepto, { ...l }); continue; }
      previa.cantidad = previa.cantidad === null || l.cantidad === null ? null : previa.cantidad + l.cantidad;
      previa.subtotalCop = previa.subtotalCop === null || l.subtotalCop === null ? null : previa.subtotalCop + l.subtotalCop;
    }
  }
  return resumirLineas([...porConcepto.values()]);
}
