import { Body, Controller, Get, HttpCode, Param, Post } from "@nestjs/common";
import { Roles } from "@thallesp/nestjs-better-auth";
import { AiService, type AiAnswer } from "./ai.service.js";

/** Asistente de inferencia local (QVAC). Solo personal de planeación: trabaja con cifras agregadas del plan. */
@Roles(["admin", "planner"])
@Controller("api/ai")
export class AiController {
  constructor(private readonly svc: AiService) {}

  @Get("status")
  status() {
    return this.svc.status();
  }

  @Post("zones/:zoneId/brief")
  @HttpCode(200)
  brief(@Param("zoneId") zoneId: string, @Body() body: { kind?: unknown }): Promise<AiAnswer> {
    return this.svc.brief(zoneId, body?.kind);
  }

  @Post("ask")
  @HttpCode(200)
  ask(@Body() body: { question?: unknown }): Promise<AiAnswer> {
    return this.svc.ask(body?.question);
  }
}
