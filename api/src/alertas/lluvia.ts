export interface ZonaLluvia {
  id_zona: string;
  nombre_zona: string;
  umbral_mm_h: number;
}

export interface Estacion {
  id_estacion: string;
  zonas_cubiertas: string;
}

export interface Medicion {
  id_estacion: string;
  fecha_hora: string;
  lluvia_mm: number;
}

export function resumirLluvia(zonas: ZonaLluvia[], estaciones: Estacion[], mediciones: Medicion[]) {
  const fecha = (hora: string) => Date.parse(`${hora.replace(" ", "T")}:00-05:00`);
  const referencia = mediciones.reduce((ultima, fila) => Math.max(ultima, fecha(fila.fecha_hora)), -Infinity);
  const estacionPorZona = new Map<string, string>();
  for (const estacion of estaciones) {
    for (const zona of estacion.zonas_cubiertas.split(",")) {
      estacionPorZona.set(zona.trim(), estacion.id_estacion);
    }
  }

  return zonas.flatMap((zona) => {
    const id_estacion = estacionPorZona.get(zona.id_zona);
    if (!id_estacion) return [];
    const superaciones = mediciones.filter((m) => m.id_estacion === id_estacion && m.lluvia_mm > zona.umbral_mm_h);
    if (!superaciones.length) return [];
    const fechaPico = superaciones.reduce((ultima, fila) => fila.fecha_hora > ultima ? fila.fecha_hora : ultima, "");
    return [{
      ...zona,
      id_estacion,
      pico_mm_h: superaciones.reduce((pico, fila) => Math.max(pico, fila.lluvia_mm), 0),
      fechaPico,
      superaciones: superaciones.length,
      activa: referencia - fecha(fechaPico) <= 24 * 60 * 60 * 1000,
      procedencia: "sintetico_reto" as const,
    }];
  }).sort((a, b) => Number(b.activa) - Number(a.activa) || b.pico_mm_h - a.pico_mm_h || a.id_zona.localeCompare(b.id_zona));
}
