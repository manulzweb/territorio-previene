import { BonusHttpErrorsFilter } from "../alerts/bonus-http-errors.filter.js";
import { BadRequestException, Body, Controller, Get, Header, Headers, HttpCode, Param, Post, UseFilters } from "@nestjs/common";
import { AllowAnonymous, Roles, Session, type UserSession } from "@thallesp/nestjs-better-auth";
import { NotAudited } from "../audit/audit.interceptor.js";
import { FamilyService } from "./family.service.js";

@UseFilters(BonusHttpErrorsFilter)
@Controller("api/family")
@Roles(["family"])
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
    if ((channel !== "sms" && channel !== "whatsapp" && channel !== "email") || typeof accepted !== "boolean") {
      throw new BadRequestException("Indica un canal válido y si aceptas recibir notificaciones");
    }
    return this.family.getProfile(session.user.id, token, { channel, accepted });
  }
}

@UseFilters(BonusHttpErrorsFilter)
@Controller("api")
export class FamilyInvitationsController {
  constructor(private readonly family: FamilyService) {}

  @Post("households/:householdId/invitation")
  @Roles(["planner"])
  @Header("Cache-Control", "no-store")
  issue(@Param("householdId") householdId: string, @Session() session: UserSession) {
    return this.family.issueInvitation(householdId, session.user.id);
  }

  @Post("invitations/:token/signup")
  @NotAudited() // An invitation token must never be written to the audit log.
  @AllowAnonymous()
  @Header("Cache-Control", "no-store")
  signup(@Param("token") token: string, @Body() body?: Record<string, unknown>) {
    const { email, password, name } = body ?? {};
    if (typeof email !== "string" || email.length > 254 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())
      || typeof password !== "string" || password.length < 10 || password.length > 128
      || (name !== undefined && (typeof name !== "string" || name.length > 120))) {
      throw new BadRequestException("Indica un correo, un nombre y una contraseña válidos");
    }
    return this.family.signup(token, email.trim().toLowerCase(), password, name?.trim() || "Familia");
  }
}
