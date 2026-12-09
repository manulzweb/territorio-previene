import { Controller, Get } from "@nestjs/common";
import { Roles } from "@thallesp/nestjs-better-auth";
import { PlanService } from "../plan/plan.service.js";
import type { ResultadoPlan, VulnerablesCriticos } from "../plan/tipos.js";

const conteosVacios = () => ({ bajo: 0, medio: 0, alto: 0, critico: 0 });

function vulnerables(datos: VulnerablesCriticos) {
  return { menores5: datos.menores5, adultosMayores: datos.adultosMayores, discapacidad: datos.personasDiscapacidad };
}

export function indicadoresDelPlan(plan: ResultadoPlan) {
  const inmueblesPorNivel = conteosVacios();
  const personasPorNivel = conteosVacios();
  for (const zona of plan.zonas) {
    for (const inmueble of zona.detalle) {
      inmueblesPorNivel[inmueble.nivelAntes]++;
      personasPorNivel[inmueble.nivelAntes] += inmueble.personas;
    }
  }

  const meta = plan.resumen.meta;
  return {
    inmueblesPorNivel, personasPorNivel, vulnerablesEnCritico: vulnerables(meta.vulnerablesCriticosAntes),
    metaReduccion: {
      criticosAntes: meta.criticosAntes, criticosDespues: meta.criticosDespues,
      criticosQueBajan: meta.inmueblesQueBajan, personasQueBajan: meta.personasQueBajan,
      vulnerablesCriticoAntes: vulnerables(meta.vulnerablesCriticosAntes),
      vulnerablesCriticoDespues: vulnerables(meta.vulnerablesCriticosDespues),
      procedencia: "escenario_proyectado" as const,
    },
    procedencia: "calculado" as const,
  };
}

@Controller("api/indicadores")
@Roles(["admin", "planificador", "campo"])
export class IndicadoresController {
  constructor(private readonly plan: PlanService) {}

  @Get()
  async indicadores() { return indicadoresDelPlan(await this.plan.plan()); }
}
