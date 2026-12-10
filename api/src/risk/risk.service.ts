import { Inject, Injectable } from '@nestjs/common';
import { calibrate, profileSnapshot, rank, simulate, type Calibration, type Changes } from './risk-engine.js';
import { profileForRevision, riskProfile, type RiskProfile } from './risk-profile.js';
import { resultsCsv, toSimulationResult, toStored, type PropertySimulationResult, type RiskLevel } from './risk-api.mapper.js';
import { parsePropertyQuery, toCollection, toDetail, type PropertyCollection, type PropertyDetail, type Provenance } from './property.presenter.js';
import { EDITION_READER, RESULT_STORE, type PropertyFilter, type PublishedEditionReader, type RiskResultStore } from './risk.ports.js';
import { isMissingTable, riskError } from './risk.errors.js';

export interface IngestionRiskSummary {
  ingestionId: string; methodId: string; revision: string; propertyCount: number; rRef: number; eRef: number;
  propertiesByLevel: Record<RiskLevel, number>;
}
/** Contract `PropertySimulationRequest.factors` (multipliers in [0, 1]). */
export interface SimulationFactors { hazard?: number; physicalVulnerability?: number; socialVulnerability?: number; exposure?: number }
const FACTOR_TO_CHANGE = { hazard: 'coef_A', physicalVulnerability: 'coef_VF', socialVulnerability: 'coef_VS', exposure: 'coef_E' } as const;

/** Validates the simulation body and maps contract factors to engine coefficients. */
export function parseSimulationRequest(body: unknown): Changes {
  if (body === undefined || body === null) return {};
  if (typeof body !== 'object' || Array.isArray(body)) throw riskError('VALIDATION_ERROR', 'El cuerpo debe ser un objeto JSON');
  const extra = Object.keys(body).filter(k => k !== 'factors');
  if (extra.length) throw riskError('VALIDATION_ERROR', `Campos desconocidos: ${extra.join(', ')}`);
  const factors = (body as { factors?: unknown }).factors;
  if (factors === undefined) return {};
  if (typeof factors !== 'object' || factors === null || Array.isArray(factors)) throw riskError('VALIDATION_ERROR', 'factors debe ser un objeto');
  const changes: Changes = {};
  for (const [k, v] of Object.entries(factors)) {
    if (!Object.prototype.hasOwnProperty.call(FACTOR_TO_CHANGE, k)) throw riskError('VALIDATION_ERROR', `Factor desconocido: ${k}`);
    if (typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > 1) throw riskError('VALIDATION_ERROR', `${k} debe ser un número entre 0 y 1`);
    changes[FACTOR_TO_CHANGE[k as keyof typeof FACTOR_TO_CHANGE]] = v;
  }
  return changes;
}

function validQuery(query: Readonly<Record<string, unknown>>): PropertyFilter {
  try {
    return parsePropertyQuery(query);
  } catch (e) {
    throw riskError('VALIDATION_ERROR', (e as Error).message);
  }
}

/**
 * Risk Engine application service (T04/T05/T06b/T08). Computes and persists the risk of an edition with the
 * pure OFICIAL-1 core and serves the risk routes from the persisted results of the published edition.
 */
@Injectable()
export class RiskService {
  readonly methodId = riskProfile.id;
  constructor(
    @Inject(EDITION_READER) private readonly reader: PublishedEditionReader,
    @Inject(RESULT_STORE) private readonly store: RiskResultStore,
  ) {}

  /**
   * Computes, ranks and persists `risk_result` for one edition (idempotent per ingestion + method).
   * Calibration (R_ref = P99, E_ref = P95, max zone events) uses the whole edition.
   * Called by the ingestion module when an edition is published (or restored).
   */
  async computeIngestion(ingestionId: string): Promise<IngestionRiskSummary> {
    const edition = await this.reader.readEdition(ingestionId);
    if (!edition) throw riskError('NOT_FOUND', 'Edición no encontrada', { ingestionId });
    if (edition.status === 'rejected' || edition.status === 'failed') {
      throw riskError('CONFLICT', `No se calcula riesgo de una edición en estado ${edition.status}`, { ingestionId });
    }
    if (edition.properties.length === 0) throw riskError('CONFLICT', 'La edición no tiene inmuebles', { ingestionId });
    const calibration = calibrate(edition.properties, ingestionId);
    const stored = rank(edition.properties, calibration).map(r => toStored(r));
    await this.store.saveEdition(calibration, profileSnapshot(calibration), stored);
    const propertiesByLevel: Record<RiskLevel, number> = { low: 0, medium: 0, high: 0, critical: 0 };
    for (const r of stored) propertiesByLevel[r.level]++;
    return {
      ingestionId, methodId: calibration.methodId, revision: calibration.revision, propertyCount: stored.length,
      rRef: calibration.rRef, eRef: calibration.eRef, propertiesByLevel,
    };
  }

  /** Published edition + its persisted calibration, checked against the running profile. */
  private async published(): Promise<{ ingestionId: string; calibration: Calibration; profile: RiskProfile }> {
    const ingestionId = await this.reader.publishedIngestionId();
    if (!ingestionId) throw riskError('NO_PUBLISHED_EDITION', 'No hay una edición de datos publicada');
    let calibration: Calibration | null;
    try {
      calibration = await this.store.loadCalibration(ingestionId, this.methodId);
    } catch (e) {
      if (isMissingTable(e)) throw riskError('RISK_UNAVAILABLE', 'El motor de riesgo aún no está desplegado (falta 002_risk.sql)');
      throw e;
    }
    if (!calibration) throw riskError('RISK_UNAVAILABLE', 'La edición publicada aún no tiene riesgo calculado', { ingestionId });
    const profile = profileForRevision(calibration.revision);
    if (!profile) {
      throw riskError('INCONSISTENT_RISK_PROFILE', 'El riesgo guardado se calculó con otra revisión del perfil; recalcule la edición',
        { ingestionId, storedRevision: calibration.revision, currentRevision: riskProfile.revision });
    }
    return { ingestionId, calibration, profile };
  }

  private provenance(): Provenance {
    return process.env.APP_MODE === 'production' ? 'calculated' : 'synthetic_challenge';
  }

  async listProperties(query: Readonly<Record<string, unknown>>): Promise<PropertyCollection> {
    const filter = validQuery(query);
    const { ingestionId } = await this.published();
    const { rows, total } = await this.store.listProperties(ingestionId, this.methodId, { ...filter, limit: filter.limit + 1 });
    return toCollection(rows, total, filter.limit, this.methodId, this.provenance());
  }

  async getProperty(propertyId: string): Promise<PropertyDetail> {
    const { ingestionId } = await this.published();
    const record = await this.store.getProperty(ingestionId, this.methodId, propertyId);
    if (!record) throw riskError('NOT_FOUND', 'Inmueble no encontrado en la edición publicada', { propertyId });
    return toDetail(record, this.methodId);
  }

  /** What-if without persistence, with the persisted calibration of the published edition (never recalibrated). */
  async simulateProperty(propertyId: string, body: unknown): Promise<PropertySimulationResult> {
    const changes = parseSimulationRequest(body);
    const { ingestionId, calibration, profile } = await this.published();
    const edition = await this.reader.readEdition(ingestionId);
    const input = edition?.properties.find(p => p.id_inmueble === propertyId);
    if (!input) throw riskError('NOT_FOUND', 'Inmueble no encontrado en la edición publicada', { propertyId });
    return toSimulationResult(simulate(input, calibration, changes, profile));
  }

  async resultsCsv(): Promise<string> {
    const { ingestionId } = await this.published();
    return resultsCsv(await this.store.allResults(ingestionId, this.methodId), this.methodId);
  }
}
