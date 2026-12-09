import { BadRequestException, ConflictException, Inject, Injectable, Logger, NotFoundException, ServiceUnavailableException } from "@nestjs/common";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { leerCostosCsv } from "./costos.js";
import { construirPlan, zonasDe } from "./plan.engine.js";
import { RIESGO_PORT, RiesgoNoDisponibleError, type RiesgoPort } from "./riesgo.port.js";
import { verificarConsistencia } from "./simulacion.js";
import type { CantidadesObra, CostoReferencia, EdicionRiesgo, OpcionesPlan, PlanZona, PlanZonaDetalle, ResultadoPlan } from "./tipos.js";

export interface SolicitudSimulacion {
  zonas?: unknown;
  coeficientes?: unknown;
  cantidadesObra?: unknown;
}

function esObjeto(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

export function sinDetalle(z: PlanZonaDetalle): PlanZona {
  const { detalle: _detalle, ...resto } = z;
  return resto;
}

@Injectable()
export class PlanService {
  private readonly log = new Logger(PlanService.name);
  private readonly costos: CostoReferencia[] | undefined;

  constructor(@Inject(RIESGO_PORT) private readonly riesgo: RiesgoPort) {
    const ruta = process.env.COSTOS_REFERENCIA_CSV ?? join(process.cwd(), "data", "costos_referencia.csv");
    try {
      this.costos = leerCostosCsv(readFileSync(ruta, "utf-8"));
    } catch {
      this.log.warn(`No se pudo leer ${ruta}: el plan se entrega sin costeo.`);
    }
  }

  private async edicion(): Promise<EdicionRiesgo> {
    let e: EdicionRiesgo | null;
    try {
      e = await this.riesgo.edicionVigente();
    } catch (err) {
      if (err instanceof RiesgoNoDisponibleError) throw new ServiceUnavailableException({ codigo: "RIESGO_NO_DISPONIBLE", mensaje: err.message });
      throw err;
    }
    if (!e) throw new ConflictException({ codigo: "SIN_EDICION_PUBLICADA", mensaje: "No hay una edición de datos publicada." });
    const problemas = verificarConsistencia(e);
    if (problemas.length > 0) {
      throw new ConflictException({
        codigo: "PERFIL_RIESGO_INCONSISTENTE",
        mensaje: `El perfil de riesgo del plan no reproduce el puntaje del Risk Engine en ${problemas.length} inmueble(s). Ej.: ${problemas.slice(0, 3).join("; ")}`,
      });
    }
    return e;
  }

  async plan(opciones: OpcionesPlan = {}): Promise<ResultadoPlan> {
    return construirPlan(await this.edicion(), { costos: this.costos, ...opciones });
  }

  async zona(idZona: string): Promise<{ plan: ResultadoPlan; zona: PlanZonaDetalle }> {
    const plan = await this.plan();
    const zona = plan.zonas.find((z) => z.id_zona === idZona);
    if (!zona) throw new NotFoundException(`La zona ${idZona} no existe en la edición vigente.`);
    return { plan, zona };
  }

  /** Simulación what-if del plan: no persiste nada; los supuestos son editables. */
  async simular(s: SolicitudSimulacion): Promise<ResultadoPlan> {
    const e = await this.edicion();
    const opciones: OpcionesPlan = { costos: this.costos };

    if (s.zonas !== undefined) {
      if (!Array.isArray(s.zonas) || !s.zonas.every((z): z is string => typeof z === "string")) {
        throw new BadRequestException("`zonas` debe ser una lista de códigos de zona.");
      }
      const conocidas = new Set(zonasDe(e));
      const desconocidas = s.zonas.filter((z) => !conocidas.has(z));
      if (desconocidas.length > 0) throw new BadRequestException(`Zonas desconocidas: ${desconocidas.join(", ")}`);
      opciones.zonas = s.zonas;
    }

    if (s.coeficientes !== undefined) {
      if (!esObjeto(s.coeficientes)) throw new BadRequestException("`coeficientes` debe ser un objeto {A, VF}.");
      const parcial: { A?: number; VF?: number } = {};
      for (const clave of ["A", "VF"] as const) {
        const v = s.coeficientes[clave];
        if (v === undefined) continue;
        if (typeof v !== "number" || !Number.isFinite(v) || v < 0 || v > 1) {
          throw new BadRequestException(`El coeficiente ${clave} debe ser un número entre 0 y 1 (multiplicador de reducción).`);
        }
        parcial[clave] = v;
      }
      opciones.coeficientes = parcial;
    }

    if (s.cantidadesObra !== undefined) {
      if (!esObjeto(s.cantidadesObra)) throw new BadRequestException("`cantidadesObra` debe ser un objeto por zona.");
      const cantidades: Record<string, CantidadesObra> = {};
      for (const [zona, q] of Object.entries(s.cantidadesObra)) {
        if (!esObjeto(q)) throw new BadRequestException(`cantidadesObra.${zona} debe ser {metrosLineales?, hectareas?}.`);
        const c: CantidadesObra = {};
        for (const clave of ["metrosLineales", "hectareas"] as const) {
          const v = q[clave];
          if (v === undefined) continue;
          if (typeof v !== "number" || !Number.isFinite(v) || v < 0) throw new BadRequestException(`cantidadesObra.${zona}.${clave} debe ser un número ≥ 0.`);
          c[clave] = v;
        }
        cantidades[zona] = c;
      }
      opciones.cantidadesObra = cantidades;
    }
    return construirPlan(e, opciones);
  }
}
