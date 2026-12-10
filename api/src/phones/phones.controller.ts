import { BadRequestException, Body, Controller, Delete, Get, Header, HttpCode, Post, UseFilters } from "@nestjs/common";
import { Roles, Session, type UserSession } from "@thallesp/nestjs-better-auth";
import { BonusHttpErrorsFilter } from "../alerts/bonus-http-errors.filter.js";
import { PhonesService } from "./phones.service.js";

/** Family mobile number: register, verify with a one-time code, replace or remove. Responses only carry the masked number. */
@UseFilters(BonusHttpErrorsFilter)
@Controller("api/family/phone")
@Roles(["family"])
export class PhonesController {
  constructor(private readonly phones: PhonesService) {}

  @Get()
  @Header("Cache-Control", "no-store")
  status(@Session() session: UserSession) {
    return this.phones.status(session.user.id);
  }

  @Post("request-code")
  @HttpCode(200)
  @Header("Cache-Control", "no-store")
  requestCode(@Session() session: UserSession, @Body() body?: Record<string, unknown>) {
    const channel = body?.channel ?? "sms";
    if (channel !== "sms" && channel !== "whatsapp") throw new BadRequestException("Canal no válido");
    return this.phones.requestCode(session.user.id, body?.phone, channel);
  }

  @Post("confirm")
  @HttpCode(200)
  @Header("Cache-Control", "no-store")
  confirm(@Session() session: UserSession, @Body() body?: Record<string, unknown>) {
    return this.phones.confirm(session.user.id, body?.code);
  }

  @Delete()
  @Header("Cache-Control", "no-store")
  remove(@Session() session: UserSession) {
    return this.phones.remove(session.user.id);
  }
}
