import { Controller, Get, UseFilters } from "@nestjs/common";
import { Roles } from "@thallesp/nestjs-better-auth";
import { PlanService } from "../plan/plan.service.js";
import { BonusHttpErrorsFilter } from "./bonus-http-errors.filter.js";

@UseFilters(BonusHttpErrorsFilter)
@Controller("api/indicators")
@Roles(["admin", "planner", "field"])
export class IndicatorsController {
  constructor(private readonly plan: PlanService) {}

  @Get()
  async indicators() {
    const plan = await this.plan.plan();
    return {
      propertiesByLevel: plan.levelCountsBefore,
      peopleByLevel: plan.peopleByLevelBefore,
      vulnerableInCritical: plan.summary.target.vulnerableCriticalBefore,
      reductionTarget: plan.summary.target,
      provenance: "calculated" as const,
    };
  }
}
