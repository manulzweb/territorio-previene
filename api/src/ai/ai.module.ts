import { Module } from "@nestjs/common";
import { PlanModule } from "../plan/plan.module.js";
import { AiController } from "./ai.controller.js";
import { AiService, QVAC_CLIENT } from "./ai.service.js";
import { HttpQvacClient, qvacConfigFromEnv } from "./qvac.client.js";

/** Inferencia 100 % local con QVAC (reto Tether). Sin credenciales el módulo responde 503 AI_NOT_CONFIGURED. */
@Module({
  imports: [PlanModule],
  controllers: [AiController],
  exports: [AiService],
  providers: [AiService, { provide: QVAC_CLIENT, useFactory: () => new HttpQvacClient(qvacConfigFromEnv(process.env)) }],
})
export class AiModule {}
