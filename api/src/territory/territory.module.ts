import { Module } from "@nestjs/common";
import { PgRiskLevelAdapter } from "./pg-risk-level.adapter.js";
import { PgTerritoryDataAdapter } from "./pg-territory-data.adapter.js";
import { TerritoryController } from "./territory.controller.js";
import { RISK_LEVEL_PORT, TERRITORY_DATA_PORT } from "./territory.ports.js";
import { TerritoryService } from "./territory.service.js";

/** Read-only territory views (T08 part): `GET /zones`, `GET /public/aggregates`. */
@Module({
  controllers: [TerritoryController],
  providers: [
    TerritoryService,
    { provide: TERRITORY_DATA_PORT, useClass: PgTerritoryDataAdapter },
    { provide: RISK_LEVEL_PORT, useClass: PgRiskLevelAdapter },
  ],
})
export class TerritoryModule {}
