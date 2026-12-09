import { Module } from "@nestjs/common";
import { AuthModule } from "@thallesp/nestjs-better-auth";
import { auth } from "./auth/auth.js";
import { HealthController } from "./health.controller.js";
import { MeController } from "./me.controller.js";
import { DbModule } from "./db/db.module.js";
import { IngestionsController } from "./ingestions/ingestions.controller.js";
import { IngestionsService } from "./ingestions/ingestions.service.js";
import { PipelineRunner } from "./ingestions/pipeline.runner.js";
import { PlanModule } from "./plan/plan.module.js";
import { AlertasController } from "./alertas/alertas.controller.js";
import { IndicadoresController } from "./alertas/indicadores.controller.js";
import { NotificacionesController } from "./notificaciones/notificaciones.controller.js";
import { NotificacionesService } from "./notificaciones/notificaciones.service.js";
import { FamiliaController } from "./familia/familia.controller.js";
import { FamiliaService } from "./familia/familia.service.js";
import { TerritoryModule } from "./territory/territory.module.js";
import { RiskModule } from "./risk/risk.module.js";

@Module({
  imports: [AuthModule.forRoot({ auth }), DbModule, PlanModule, RiskModule, TerritoryModule],
  controllers: [HealthController, MeController, IngestionsController, AlertasController, IndicadoresController,
    NotificacionesController, FamiliaController],
  providers: [IngestionsService, PipelineRunner, NotificacionesService, FamiliaService],
})
export class AppModule {}
