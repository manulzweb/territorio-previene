import { Body, Controller, Get, Header, HttpCode, Param, Post, Query } from '@nestjs/common';
import { Roles } from '@thallesp/nestjs-better-auth';
import { RiskService } from './risk.service.js';
import type { PropertyCollection, PropertyDetail } from './property.presenter.js';
import type { PropertySimulationResult } from './risk-api.mapper.js';

/**
 * Risk routes of contract v1.0.0 (tag `risk`). Roles follow each operation's `x-roles`; anonymous (`public`) never reaches them.
 * TODO(field zone): the contract limits `field` to its assigned zone; the auth layer does not expose the assignment yet
 * (`PUT /users/{userId}/zone`, claude-backend), so `field` currently reads every zone.
 */
@Controller('api')
export class PropertiesController {
  constructor(private readonly risk: RiskService) {}

  @Roles(['admin', 'planner', 'field'])
  @Get('properties')
  list(@Query() query: Record<string, unknown>): Promise<PropertyCollection> {
    return this.risk.listProperties(query);
  }

  @Roles(['admin', 'planner', 'field'])
  @Get('properties/:propertyId')
  detail(@Param('propertyId') propertyId: string): Promise<PropertyDetail> {
    return this.risk.getProperty(propertyId);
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
