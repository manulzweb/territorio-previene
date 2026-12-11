import { Body, Controller, Get, Header, HttpCode, Inject, NotFoundException, Param, Post } from "@nestjs/common";
import { Roles, Session, type UserSession } from "@thallesp/nestjs-better-auth";
import type { Pool } from "pg";
import { PG_POOL } from "../db/db.module.js";
import { showPeople } from "../common/privacy.js";
import { zoneForFieldUser } from "../field/assigned-zone.js";
import { csvCell } from "./csv.js";
import { MEASURE_LABEL } from "./plan.engine.js";
import { PlanService, withoutDetails, type PlanSimulationRequest } from "./plan.service.js";
import type { PlanSimulationResult, PlanSummary, PlanZone, PlanZoneDetail } from "./types.js";

/**
 * Deliverable 3 header (data file required by the challenge, kept in Spanish like results.csv; NAMING.md §8.6).
 */
export const PLAN_CSV_HEADER = [
  "prioridad", "id_zona", "medida_principal", "inmuebles", "indice_prioridad",
  "criticos_antes", "criticos_despues", "criticos_que_bajan", "regla",
  "criticos_mitigados", "criticos_reubicados",
];
/** Columns with people counts; they are added back only when SHOW_PEOPLE_FIGURES=true (src/common/privacy.ts). */
export const PLAN_CSV_PEOPLE_HEADER = ["personas", "personas_que_bajan", "personas_que_salen_de_critico"];

/** Plan by zone (T06). Read: admin, planner, field. */
@Roles(["admin", "planner", "field"])
@Controller("api")
export class PlanController {
  constructor(private readonly svc: PlanService, @Inject(PG_POOL) private readonly pool: Pool) {}

  /** listPlanZones: plan by zone ordered by priority, without per-property detail. */
  @Get("plan")
  async listPlanZones(@Session() session: UserSession): Promise<PlanZone[]> {
    return (await this.visibleZones(session)).map(withoutDetails);
  }

  /** getPlanSummary: global target, sensitivity, assumptions and total cost. */
  @Get("plan/summary")
  async getPlanSummary(): Promise<PlanSummary> {
    return (await this.svc.plan()).summary;
  }

  /** downloadPlanCsv: deliverable 3, one row per zone. */
  @Get("plan.csv")
  @Header("Content-Type", "text/csv; charset=utf-8")
  async downloadPlanCsv(@Session() session: UserSession): Promise<string> {
    const zones = await this.visibleZones(session);
    const people = showPeople();
    const rows = zones.map((z) => [
      z.priority, z.zoneId, MEASURE_LABEL[z.measure], z.propertyCount, z.priorityIndex.toFixed(2),
      z.target.criticalBefore, z.target.criticalAfter, z.target.criticalLowered, z.rule,
      z.target.criticalMitigated, z.target.criticalRelocated,
      ...(people ? [z.peopleCount, z.target.peopleLowered, z.target.criticalPeopleLowered] : []),
    ].map(csvCell).join(","));
    return [[...PLAN_CSV_HEADER, ...(people ? PLAN_CSV_PEOPLE_HEADER : [])].join(","), ...rows].join("\n") + "\n";
  }

  /** getPlanZone: zone plan with per-property detail (measure, rules, order, score before/after). */
  @Get("plan/:zoneId")
  async getPlanZone(@Param("zoneId") zoneId: string, @Session() session: UserSession): Promise<PlanZoneDetail> {
    const assignedZone = await zoneForFieldUser(this.pool, session.user);
    if (assignedZone && assignedZone !== zoneId) throw new NotFoundException("Zona no encontrada");
    return this.svc.zone(zoneId);
  }

  /** simulatePlan: recompute with editable assumptions (hazard ×0.6, physical vulnerability ×0.5); not persisted. */
  @Roles(["admin", "planner"])
  @Post("simulations")
  @HttpCode(200)
  async simulatePlan(@Body() body: PlanSimulationRequest): Promise<PlanSimulationResult> {
    return this.svc.simulate(body ?? {});
  }
  private async visibleZones(session: UserSession) {
    const zoneId = await zoneForFieldUser(this.pool, session.user);
    const { zones } = await this.svc.plan();
    return zoneId ? zones.filter((zone) => zone.zoneId === zoneId) : zones;
  }
}
