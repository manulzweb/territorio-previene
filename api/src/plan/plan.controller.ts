import { Body, Controller, Get, Header, HttpCode, Param, Post } from "@nestjs/common";
import { Roles } from "@thallesp/nestjs-better-auth";
import { MEASURE_LABEL } from "./plan.engine.js";
import { PlanService, withoutDetails, type PlanSimulationRequest } from "./plan.service.js";
import type { PlanSimulationResult, PlanSummary, PlanZone, PlanZoneDetail } from "./types.js";

function cell(v: string | number): string {
  const t = String(v);
  return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
}

/**
 * Deliverable 3 header (data file required by the challenge, kept in Spanish like results.csv; NAMING.md §8.6).
 */
export const PLAN_CSV_HEADER = [
  "prioridad", "id_zona", "medida_principal", "inmuebles", "personas", "indice_prioridad",
  "criticos_antes", "criticos_despues", "criticos_que_bajan", "personas_que_bajan", "regla",
];

/** Plan by zone (T06). Read: admin, planner, field. TODO: `field` only sees its zone once assignment exists. */
@Roles(["admin", "planner", "field"])
@Controller("api")
export class PlanController {
  constructor(private readonly svc: PlanService) {}

  /** listPlanZones: plan by zone ordered by priority, without per-property detail. */
  @Get("plan")
  async listPlanZones(): Promise<PlanZone[]> {
    return (await this.svc.plan()).zones.map(withoutDetails);
  }

  /** getPlanSummary: global target, sensitivity, assumptions and total cost. */
  @Get("plan/summary")
  async getPlanSummary(): Promise<PlanSummary> {
    return (await this.svc.plan()).summary;
  }

  /** downloadPlanCsv: deliverable 3, one row per zone. */
  @Get("plan.csv")
  @Header("Content-Type", "text/csv; charset=utf-8")
  async downloadPlanCsv(): Promise<string> {
    const { zones } = await this.svc.plan();
    const rows = zones.map((z) => [
      z.priority, z.zoneId, MEASURE_LABEL[z.measure], z.propertyCount, z.peopleCount, z.priorityIndex.toFixed(2),
      z.target.criticalBefore, z.target.criticalAfter, z.target.criticalLowered, z.target.peopleLowered, z.rule,
    ].map(cell).join(","));
    return [PLAN_CSV_HEADER.join(","), ...rows].join("\n") + "\n";
  }

  /** getPlanZone: zone plan with per-property detail (measure, rules, order, score before/after). */
  @Get("plan/:zoneId")
  async getPlanZone(@Param("zoneId") zoneId: string): Promise<PlanZoneDetail> {
    return this.svc.zone(zoneId);
  }

  /** simulatePlan: recompute with editable assumptions (hazard ×0.6, physical vulnerability ×0.5); not persisted. */
  @Roles(["admin", "planner"])
  @Post("simulations")
  @HttpCode(200)
  async simulatePlan(@Body() body: PlanSimulationRequest): Promise<PlanSimulationResult> {
    return this.svc.simulate(body ?? {});
  }
}
