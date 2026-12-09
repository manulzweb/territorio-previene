import { Body, Controller, Get, Header, HttpCode, Param, Post } from "@nestjs/common";
import { Roles } from "@thallesp/nestjs-better-auth";
import { PlanService, sinDetalle, type SolicitudSimulacion } from "./plan.service.js";
import type { PlanZona, ResultadoPlan } from "./tipos.js";

function celda(v: string | number): string {
  const t = String(v);
  return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
}

/** Plan por zona (T06). Lectura: admin, planificador, campo. TODO: `campo` solo su zona cuando exista la asignación. */
@Roles(["admin", "planificador", "campo"])
@Controller("api")
export class PlanController {
  constructor(private readonly svc: PlanService) {}

  /** Plan por zona ordenado por prioridad (contrato `PlanZona` de openapi.yaml). */
  @Get("plan")
  async plan(): Promise<PlanZona[]> {
    return (await this.svc.plan()).zonas.map(sinDetalle);
  }

  /** Meta global, supuestos y costo total del plan. */
  @Get("plan/resumen")
  async resumen(): Promise<Omit<ResultadoPlan, "zonas">> {
    const { zonas: _zonas, ...resto } = await this.svc.plan();
    return resto;
  }

  /** Entregable 3: plan por zona exportable. */
  @Get("plan.csv")
  @Header("Content-Type", "text/csv; charset=utf-8")
  async csv(): Promise<string> {
    const { zonas } = await this.svc.plan();
    const cab = ["prioridad", "id_zona", "medida_principal", "inmuebles", "personas", "indice_prioridad", "criticos_antes", "criticos_despues", "inmuebles_que_bajan", "personas_que_bajan", "regla"];
    const filas = zonas.map((z) => [
      z.prioridad, z.id_zona, z.medida, z.inmuebles, z.personas, z.indicePrioridad.toFixed(2),
      z.meta.criticosAntes, z.meta.criticosDespues, z.meta.inmueblesQueBajan, z.meta.personasQueBajan, z.regla,
    ].map(celda).join(","));
    return [cab.join(","), ...filas].join("\n") + "\n";
  }

  /** Detalle de una zona: cada inmueble con su medida, regla, orden y puntaje antes/después. */
  @Get("plan/:idZona")
  async zona(@Param("idZona") idZona: string) {
    return (await this.svc.zona(idZona)).zona;
  }

  /** Recalcula con medidas y supuestos editables (A×0.6, VF×0.5); no persiste. */
  @Roles(["admin", "planificador"])
  @Post("simulaciones")
  @HttpCode(200)
  async simular(@Body() body: SolicitudSimulacion) {
    const r = await this.svc.simular(body ?? {});
    return { ...r, etiqueta: "simulacion_hipotetica", zonas: r.zonas.map(sinDetalle) };
  }
}
