import { Body, Controller, Get, Header, HttpCode, Inject, NotFoundException, Param, Post, Query } from '@nestjs/common';
import { Roles, Session, type UserSession } from '@thallesp/nestjs-better-auth';
import type { Pool } from "pg";
import { PG_POOL } from "../db/db.module.js";
import { zoneForFieldUser } from "../field/assigned-zone.js";
import { RiskService } from './risk.service.js';
import type { PropertyCollection, PropertyDetail } from './property.presenter.js';
import type { PropertySimulationResult } from './risk-api.mapper.js';

/**
 * Risk routes of contract v1.0.0 (tag `risk`). Roles follow each operation's `x-roles`; anonymous (`public`) never reaches them.
 */
@Controller('api')
export class PropertiesController {
  constructor(private readonly risk: RiskService, @Inject(PG_POOL) private readonly pool: Pool) {}

  @Roles(['admin', 'planner', 'field'])
  @Get('properties')
  async list(@Query() query: Record<string, unknown>, @Session() session: UserSession): Promise<PropertyCollection> {
    const zoneId = await zoneForFieldUser(this.pool, session.user);
    return this.risk.listProperties(zoneId ? { ...query, zoneId } : query);
  }

  @Roles(['admin', 'planner', 'field'])
  @Get('properties/:propertyId')
  async detail(@Param('propertyId') propertyId: string, @Session() session: UserSession): Promise<PropertyDetail> {
    const zoneId = await zoneForFieldUser(this.pool, session.user);
    const property = await this.risk.getProperty(propertyId);
    if (zoneId && property.zoneId !== zoneId) throw new NotFoundException("Inmueble no encontrado");
    return property;
  }

  @Roles(['admin', 'planner'])
  @Post('properties/:propertyId/simulation')
  @HttpCode(200)
  simulate(@Param('propertyId') propertyId: string, @Body() body: unknown): Promise<PropertySimulationResult> {
    return this.risk.simulateProperty(propertyId, body);
  }

  @Roles(['admin', 'planner'])
  @Get('results.csv')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="resultados_riesgo.csv"')
  csv(): Promise<string> {
    return this.risk.resultsCsv();
  }
}
