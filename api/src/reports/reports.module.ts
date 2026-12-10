import { Module } from "@nestjs/common";
import { AiModule } from "../ai/ai.module.js";
import { PlanModule } from "../plan/plan.module.js";
import { ReportsController } from "./reports.controller.js";
import { ReportsService } from "./reports.service.js";

@Module({
  imports: [PlanModule, AiModule],
  controllers: [ReportsController],
  providers: [ReportsService],
})
export class ReportsModule {}
