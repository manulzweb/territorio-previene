import { Controller, Get, Query } from "@nestjs/common";
import { AllowAnonymous, Roles } from "@thallesp/nestjs-better-auth";
import { parseTerritorialLevel, TerritoryService } from "./territory.service.js";
import type { PublicAggregates, ZoneCollection } from "./territory.types.js";

/**
 * Contract roles (`x-roles`): admin, planner, field. The legacy Spanish role values (`planificador`, `campo`)
 * stay accepted until claude-backend migrates `user.role` (NAMING.md §2). TODO(remove legacy roles after migration).
 */
const ZONE_ROLES = ["admin", "planner", "field", "planificador", "campo"];

@Controller("api")
export class TerritoryController {
  constructor(private readonly territory: TerritoryService) {}

  /**
   * `listZones`. TODO(field zone scope): the session has no assigned `zoneId` yet (claude-backend,
   * `PUT /users/{userId}/zone`); until then `field` users see every zone, as the other read endpoints do.
   */
  @Get("zones")
  @Roles(ZONE_ROLES)
  listZones(): Promise<ZoneCollection> {
    return this.territory.listZones();
  }

  /** `getPublicAggregates`: anonymous, aggregates only (no property ids, households or coordinates). */
  @Get("public/aggregates")
  @AllowAnonymous()
  getPublicAggregates(@Query("territorialLevel") territorialLevel?: string): Promise<PublicAggregates> {
    return this.territory.publicAggregates(parseTerritorialLevel(territorialLevel));
  }
}
