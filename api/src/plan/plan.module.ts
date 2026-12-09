import { Module } from "@nestjs/common";
import { PgRiesgoAdapter } from "./pg-riesgo.adapter.js";
import { PlanController } from "./plan.controller.js";
import { PlanService } from "./plan.service.js";
import { RIESGO_PORT } from "./riesgo.port.js";

/** Intervention Engine (T06). Consume el riesgo por el puerto `RIESGO_PORT`; cambiar de adaptador no toca el motor. */
@Module({
  controllers: [PlanController],
  providers: [PlanService, PgRiesgoAdapter, { provide: RIESGO_PORT, useExisting: PgRiesgoAdapter }],
  exports: [PlanService],
})
export class PlanModule {}
