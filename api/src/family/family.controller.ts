import { BonusHttpErrorsFilter } from "../alerts/bonus-http-errors.filter.js";
import { BadRequestException, Body, Controller, Get, Header, Headers, HttpCode, Param, ParseUUIDPipe, Post, Req, UseFilters } from "@nestjs/common";
import type { Request } from "express";
import { AllowAnonymous, Roles, Session, type UserSession } from "@thallesp/nestjs-better-auth";
import { Audited, NotAudited } from "../audit/audit.interceptor.js";
import { RateLimiter } from "../security/rate-limit.js";
import { FamilyService, MAX_BATCH } from "./family.service.js";

const ZONE_ID = /^[A-Za-z0-9_-]{1,40}$/;
const HOUSEHOLD_ID = /^[A-Za-z0-9_-]{1,40}$/;
// QR generation per staff user and anonymous token checks per client address.
const issueLimiter = new RateLimiter(Number(process.env.INVITATION_ISSUE_PER_MINUTE ?? 300), 60_000);
const publicLimiter = new RateLimiter(Number(process.env.INVITATION_PUBLIC_PER_MINUTE ?? 30), 60_000);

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
  @Audited("invitation.issue", "household")
  @Header("Cache-Control", "no-store")
  issue(@Param("householdId") householdId: string, @Session() session: UserSession) {
    if (!HOUSEHOLD_ID.test(householdId)) throw new BadRequestException("householdId inválido");
    issueLimiter.consume(session.user.id);
    return this.family.issueInvitation(householdId, session.user.id);
  }

  @Get("households/:householdId/invitations")
  @Roles(["planner", "admin"])
  @Header("Cache-Control", "no-store")
  history(@Param("householdId") householdId: string) {
    if (!HOUSEHOLD_ID.test(householdId)) throw new BadRequestException("householdId inválido");
    return this.family.householdInvitations(householdId);
  }

  @Get("zones/:zoneId/invitations")
  @Roles(["planner", "admin"])
  @Header("Cache-Control", "no-store")
  zone(@Param("zoneId") zoneId: string) {
    if (!ZONE_ID.test(zoneId)) throw new BadRequestException("zoneId inválido");
    return this.family.zoneInvitations(zoneId);
  }

  /** Printable batch: one fresh invitation (QR) per selected household of the zone. */
  @Post("zones/:zoneId/invitations")
  @Roles(["planner"])
  @Audited("invitation.issue_batch", "zone")
  @Header("Cache-Control", "no-store")
  batch(@Param("zoneId") zoneId: string, @Body() body: Record<string, unknown> | undefined, @Session() session: UserSession) {
    const ids = body?.householdIds;
    if (!ZONE_ID.test(zoneId) || !Array.isArray(ids) || ids.length === 0 || ids.length > MAX_BATCH
      || ids.some((id) => typeof id !== "string" || !HOUSEHOLD_ID.test(id))) {
      throw new BadRequestException({ code: "VALIDATION_ERROR", message: `Indica una zona y entre 1 y ${MAX_BATCH} hogares` });
    }
    issueLimiter.consume(session.user.id, ids.length);
    return this.family.issueZoneBatch(zoneId, ids as string[], session.user.id);
  }

  @Post("invitations/:invitationId/revoke")
  @Roles(["planner", "admin"])
  @HttpCode(200)
  @Audited("invitation.revoke", "invitation")
  @Header("Cache-Control", "no-store")
  revoke(@Param("invitationId", ParseUUIDPipe) invitationId: string, @Session() session: UserSession) {
    return this.family.revokeInvitation(invitationId, session.user.id);
  }

  /** QR landing pre-check. The token travels in the path, so this route is excluded from the audit log. */
  @Get("invitations/:token/status")
  @NotAudited()
  @AllowAnonymous()
  @Header("Cache-Control", "no-store")
  status(@Param("token") token: string, @Req() req: Request) {
    publicLimiter.consume(`status:${req.ip ?? "unknown"}`);
    return this.family.tokenStatus(token);
  }

  @Post("invitations/:token/signup")
  @NotAudited() // An invitation token must never be written to the audit log.
  @AllowAnonymous()
  @Header("Cache-Control", "no-store")
  signup(@Param("token") token: string, @Req() req: Request, @Body() body?: Record<string, unknown>) {
    publicLimiter.consume(`signup:${req.ip ?? "unknown"}`);
    const { email, password, name } = body ?? {};
    if (typeof email !== "string" || email.length > 254 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())
      || typeof password !== "string" || password.length < 10 || password.length > 128
      || (name !== undefined && (typeof name !== "string" || name.length > 120))) {
      throw new BadRequestException("Indica un correo, un nombre y una contraseña válidos");
    }
    return this.family.signup(token, email.trim().toLowerCase(), password, name?.trim() || "Familia");
  }
}
