import { BonusHttpErrorsFilter } from "../alerts/bonus-http-errors.filter.js";
import { BadRequestException, Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, UseFilters } from "@nestjs/common";
import { Roles, Session, type UserSession } from "@thallesp/nestjs-better-auth";
import { NotificationsService } from "./notifications.service.js";

@UseFilters(BonusHttpErrorsFilter)
@Controller("api/notifications")
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get()
  @Roles(["admin", "planner", "planificador"])
  list() { return this.notifications.list(); }

  @Post()
  @Roles(["planner", "planificador"])
  create(@Body() body: Record<string, unknown> | undefined) {
    const { zoneId, channel, type } = body ?? {};
    if (typeof zoneId !== "string" || !zoneId.trim() || (channel !== "sms" && channel !== "whatsapp")
      || (type !== "zone_alert" && type !== "household_message")) {
      throw new BadRequestException("Se requieren zona, canal y tipo válidos");
    }
    return this.notifications.create({ zoneId, channel, type });
  }

  @Post(":notificationId/approve")
  @HttpCode(202)
  @Roles(["planner", "planificador"])
  approve(@Param("notificationId", ParseUUIDPipe) id: string, @Session() session: UserSession) {
    return this.notifications.approve(id, session.user.id);
  }
}
