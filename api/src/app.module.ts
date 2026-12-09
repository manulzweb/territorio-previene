import { Module } from "@nestjs/common";
import { AuthModule } from "@thallesp/nestjs-better-auth";
import { auth } from "./auth/auth.js";
import { HealthController } from "./health.controller.js";
import { MeController } from "./me.controller.js";
import { DbModule } from "./db/db.module.js";
import { IngestasController } from "./ingestas/ingestas.controller.js";
import { IngestasService } from "./ingestas/ingestas.service.js";
import { PipelineRunner } from "./ingestas/pipeline.runner.js";
import { PlanModule } from "./plan/plan.module.js";
import { AlertasController } from "./alertas/alertas.controller.js";
import { IndicadoresController } from "./alertas/indicadores.controller.js";
import { NotificacionesController } from "./notificaciones/notificaciones.controller.js";
import { NotificacionesService } from "./notificaciones/notificaciones.service.js";
import { FamiliaController } from "./familia/familia.controller.js";
import { FamiliaService } from "./familia/familia.service.js";
import { TerritoryModule } from "./territory/territory.module.js";

@Module({
  imports: [AuthModule.forRoot({ auth }), DbModule, PlanModule, TerritoryModule],
  controllers: [HealthController, MeController, IngestasController, AlertasController, IndicadoresController,
    NotificacionesController, FamiliaController],
  providers: [IngestasService, PipelineRunner, NotificacionesService, FamiliaService],
})
export class AppModule {}
