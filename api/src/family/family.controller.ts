import { BonusHttpErrorsFilter } from "../alerts/bonus-http-errors.filter.js";
import { BadRequestException, Body, Controller, Get, Header, Headers, HttpCode, Post, UseFilters } from "@nestjs/common";
import { Roles, Session, type UserSession } from "@thallesp/nestjs-better-auth";
import { FamilyService } from "./family.service.js";

@UseFilters(BonusHttpErrorsFilter)
@Controller("api/family")
@Roles(["family", "familia"])
export class FamilyController {
  constructor(private readonly family: FamilyService) {}

  @Get("profile")
  @Header("Cache-Control", "no-store")
  profile(@Session() session: UserSession, @Headers("x-family-invitation") token?: string) {
    return this.family.getProfile(session.user.id, token);
  }

  @Post("consent")
  @HttpCode(200)
  @Header("Cache-Control", "no-store")
  consent(@Session() session: UserSession, @Headers("x-family-invitation") token: string | undefined,
    @Body() body: Record<string, unknown> | undefined) {
    const { channel, accepted } = body ?? {};
    if ((channel !== "sms" && channel !== "whatsapp") || typeof accepted !== "boolean") {
      throw new BadRequestException("Indica un canal válido y si aceptas recibir notificaciones");
    }
    return this.family.getProfile(session.user.id, token, { channel, accepted });
  }
}
