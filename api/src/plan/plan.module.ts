import { Module } from "@nestjs/common";
import { PgRiskAdapter } from "./pg-risk.adapter.js";
import { PlanController } from "./plan.controller.js";
import { PlanService } from "./plan.service.js";
import { RISK_PORT } from "./risk.port.js";

/** Intervention Engine (T06). Consumes risk through `RISK_PORT`; swapping the adapter does not touch the engine. */
@Module({
  controllers: [PlanController],
  providers: [PlanService, PgRiskAdapter, { provide: RISK_PORT, useExisting: PgRiskAdapter }],
  exports: [PlanService],
})
export class PlanModule {}
