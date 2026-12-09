import { Controller, Get, Inject, UseFilters } from "@nestjs/common";
import { Roles } from "@thallesp/nestjs-better-auth";
import type { Pool } from "pg";
import { PG_POOL } from "../db/db.module.js";
import { PlanService } from "../plan/plan.service.js";
import type { LevelCounts, PlanResult, RiskLevel } from "../plan/types.js";
import { BonusHttpErrorsFilter } from "./bonus-http-errors.filter.js";

export function indicatorsFromPlan(plan: PlanResult, peopleByLevel: LevelCounts) {
  return {
    propertiesByLevel: plan.levelCountsBefore,
    peopleByLevel,
    vulnerableInCritical: plan.summary.target.vulnerableCriticalBefore,
    reductionTarget: plan.summary.target,
    provenance: "calculated" as const,
  };
}

@UseFilters(BonusHttpErrorsFilter)
@Controller("api/indicators")
@Roles(["admin", "planner", "planificador", "field", "campo"])
export class IndicatorsController {
  constructor(private readonly plan: PlanService, @Inject(PG_POOL) private readonly pool: Pool) {}

  @Get()
  async indicators() {
    const plan = await this.plan.plan();
    const { rows } = await this.pool.query<{ level: RiskLevel; people: string }>(`SELECT r.level,
      SUM(COALESCE(p.people_count, CASE WHEN COALESCE(NULLIF(p.data->>'people_count', ''), p.data->>'num_personas') ~ '^[0-9]+$'
        THEN COALESCE(NULLIF(p.data->>'people_count', ''), p.data->>'num_personas')::numeric END, 0)) AS people
      FROM risk_result r
      JOIN property p ON p.ingestion_id=r.ingestion_id AND p.property_id=r.property_id
      WHERE r.ingestion_id=$1 AND r.method_id=$2 AND r.deleted_at IS NULL AND p.deleted_at IS NULL
      GROUP BY r.level`, [plan.ingestionId, plan.methodId]);
    const peopleByLevel: LevelCounts = { low: 0, medium: 0, high: 0, critical: 0 };
    for (const row of rows) {
      if (Object.hasOwn(peopleByLevel, row.level)) peopleByLevel[row.level] = Number(row.people);
    }
    return indicatorsFromPlan(plan, peopleByLevel);
  }
}
