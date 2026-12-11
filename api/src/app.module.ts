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
import { RiskModule } from "./risk/risk.module.js";
import { TerritoryModule } from "./territory/territory.module.js";
import { AlertsController } from "./alerts/alerts.controller.js";
import { IndicatorsController } from "./alerts/indicators.controller.js";
import { NotificationsController } from "./notifications/notifications.controller.js";
import { NotificationsService } from "./notifications/notifications.service.js";
import { UsersController } from "./users/users.controller.js";
import { FamilyController, FamilyInvitationsController } from "./family/family.controller.js";
import { SessionsController } from "./sessions/sessions.controller.js";
import { SessionsService } from "./sessions/sessions.service.js";
import { FamilyService } from "./family/family.service.js";
import { PhonesModule } from "./phones/phones.module.js";
import { MessagingModule } from "./messaging/messaging.module.js";
import { AuditModule } from "./audit/audit.module.js";
import { ConsentModule } from "./consent/consent.module.js";
import { FieldModule } from "./field/field.module.js";
import { ReportsModule } from "./reports/reports.module.js";
import { PushModule } from "./push/push.module.js";
import { AiModule } from "./ai/ai.module.js";

@Module({
  imports: [AuthModule.forRoot({ auth }), DbModule, PlanModule, RiskModule, TerritoryModule,
    MessagingModule, PushModule, PhonesModule, AuditModule, FieldModule, ConsentModule, ReportsModule, AiModule],
  controllers: [HealthController, MeController, IngestionsController, AlertsController, IndicatorsController,
    NotificationsController, FamilyController, FamilyInvitationsController, SessionsController, UsersController],
  providers: [IngestionsService, PipelineRunner, NotificationsService, FamilyService, SessionsService],
})
export class AppModule {}
