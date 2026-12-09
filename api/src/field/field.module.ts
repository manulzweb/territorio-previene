import { Module } from "@nestjs/common";
import { VisitsController } from "./visits.controller.js";
import { VisitsService } from "./visits.service.js";

/** Field visits with photo and geolocation, and field zone assignment. */
@Module({
  controllers: [VisitsController],
  providers: [VisitsService],
  exports: [VisitsService],
})
export class FieldModule {}
