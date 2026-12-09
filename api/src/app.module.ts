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
import { AlertsController } from "./alerts/alerts.controller.js";
import { IndicatorsController } from "./alerts/indicators.controller.js";
import { NotificationsController } from "./notifications/notifications.controller.js";
import { NotificationsService } from "./notifications/notifications.service.js";
import { FamilyController } from "./family/family.controller.js";
import { FamilyService } from "./family/family.service.js";

@Module({
  imports: [AuthModule.forRoot({ auth }), DbModule, PlanModule],
  controllers: [HealthController, MeController, IngestasController, AlertsController, IndicatorsController,
    NotificationsController, FamilyController],
  providers: [IngestasService, PipelineRunner, NotificationsService, FamilyService],
})
export class AppModule {}
