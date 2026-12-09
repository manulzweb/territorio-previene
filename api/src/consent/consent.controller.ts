import { Body, Controller, Get, Header, HttpCode, Param, Post, UseFilters } from "@nestjs/common";
import { AllowAnonymous, Roles, Session, type UserSession } from "@thallesp/nestjs-better-auth";
import { ApiErrorsFilter } from "../common/api-errors.filter.js";
import { VisitsService } from "../field/visits.service.js";
import { ConsentService, parseCheck, parseRecord } from "./consent.service.js";

/** Ley 1581 de 2012: privacy notice, consent captured in the field, history and the pre-send check. */
@UseFilters(ApiErrorsFilter)
@Controller("api")
export class ConsentController {
  constructor(private readonly consent: ConsentService, private readonly visits: VisitsService) {}

  /** Current privacy notice (shown before asking for consent anywhere: family portal, field, forms). */
  @Get("consent/policy")
  @AllowAnonymous()
  @Header("Cache-Control", "public, max-age=300")
  policy() {
    return this.consent.currentPolicy();
  }

  /** Consent given (or revoked) in person, after reading the notice to the household. */
  @Post("consent/records")
  @Roles(["field", "planner", "campo", "planificador"])
  async record(@Session() s: UserSession, @Body() body: unknown) {
    const actor = { id: s.user.id, role: (s.user as { role?: string | null }).role ?? "" };
    const zone = await this.visits.scopeZone(actor);
    return this.consent.record(actor, parseRecord(body), zone);
  }

  /**
   * Pre-send check for the message queue: `{ items: [{ householdId, channel }] }` (up to 1000) or `{ zoneId, channel }`.
   * Read-only, so it is not audited per call; the queue audits each send.
   */
  @Post("consent/check")
  @HttpCode(200)
  @Roles(["admin", "planner", "planificador"])
  @Header("Cache-Control", "no-store")
  async check(@Body() body: unknown) {
    const req = parseCheck(body);
    if ("zoneId" in req) return this.consent.checkZone(req.zoneId, req.channel);
    return { decisions: await this.consent.check(req.items) };
  }

  @Get("properties/:propertyId/consents")
  @Roles(["field", "planner", "campo", "planificador"])
  @Header("Cache-Control", "no-store")
  async propertyHouseholds(@Session() s: UserSession, @Param("propertyId") propertyId: string) {
    const actor = { id: s.user.id, role: (s.user as { role?: string | null }).role ?? "" };
    return this.consent.propertyHouseholds(propertyId, await this.visits.scopeZone(actor));
  }

  @Get("households/:householdId/consents")
  @Roles(["admin", "planner", "planificador"])
  @Header("Cache-Control", "no-store")
  history(@Param("householdId") householdId: string) {
    return this.consent.history(householdId);
  }
}
