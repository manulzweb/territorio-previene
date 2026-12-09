import { Module } from '@nestjs/common';
import { PgEditionReader } from './pg-edition.reader.js';
import { PgRiskResultStore } from './pg-risk-result.store.js';
import { PropertiesController } from './properties.controller.js';
import { EDITION_READER, RESULT_STORE } from './risk.ports.js';
import { RiskService } from './risk.service.js';
import { ZoneEventsSource } from './zone-events.source.js';

/** Risk Engine OFICIAL-1 (T04–T06b, T08). Exports `RiskService` for the ingestion publish hook. */
@Module({
  controllers: [PropertiesController],
  providers: [
    { provide: ZoneEventsSource, useFactory: () => new ZoneEventsSource() },
    PgEditionReader, PgRiskResultStore, RiskService,
    { provide: EDITION_READER, useExisting: PgEditionReader },
    { provide: RESULT_STORE, useExisting: PgRiskResultStore },
  ],
  exports: [RiskService],
})
export class RiskModule {}
