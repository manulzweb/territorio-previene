import { Module } from "@nestjs/common";
import { FieldModule } from "../field/field.module.js";
import { ConsentController } from "./consent.controller.js";
import { ConsentService } from "./consent.service.js";

/**
 * Ley 1581 consent. The message queue imports this module and calls `ConsentService.check()` (or `canMessage()`)
 * right before each send; `POST /api/consent/check` exposes the same decision over HTTP.
 */
@Module({
  imports: [FieldModule],
  controllers: [ConsentController],
  providers: [ConsentService],
  exports: [ConsentService],
})
export class ConsentModule {}
