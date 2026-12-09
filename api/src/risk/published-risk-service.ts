import { aggregateZones, calibrate, exportCsv, profileSnapshot, rank, simulate, type Changes, type RiskInput } from './risk-engine';
import { riskProfile, type RiskProfile } from './risk-profile';

/**
 * Puerto de lectura que implementa el adaptador NestJS/Postgres: edición + inmuebles + agregados de hogares
 * + eventos por zona + banderas del pipeline, en un solo snapshot consistente. Nunca filas en borrador,
 * rechazadas o con baja lógica.
 */
export interface PublishedEdition { id: string; estado: 'publicada'; inmuebles: readonly RiskInput[] }
export interface PublishedEditionReader { getPublishedEdition(): Promise<PublishedEdition | null> }

/** Servicio de aplicación, independiente de NestJS y del esquema SQL. La autorización de rutas es del host. */
export class PublishedRiskService {
  constructor(private readonly reader: PublishedEditionReader, private readonly profile: RiskProfile = riskProfile) {}
  private async snapshot() {
    const edition = await this.reader.getPublishedEdition();
    if (!edition || edition.estado !== 'publicada') throw new Error('NO_PUBLISHED_EDITION');
    return { edition, calibration: calibrate(edition.inmuebles, edition.id, this.profile) };
  }
  async results() { const { edition, calibration } = await this.snapshot(); return rank(edition.inmuebles, calibration, this.profile); }
  async simulation(id: string, changes: Changes) {
    const { edition, calibration } = await this.snapshot();
    const input = edition.inmuebles.find(r => r.id_inmueble === id);
    if (!input) throw new Error('PROPERTY_NOT_FOUND');
    return simulate(input, calibration, changes, this.profile);
  }
  async csv() { return exportCsv(await this.results()); }
  async publicZones() { const { edition, calibration } = await this.snapshot(); return aggregateZones(edition.inmuebles, rank(edition.inmuebles, calibration, this.profile), this.profile); }
  /** Perfil vigente para que el plan recalcule sin derivar R_ref (petición claude-plan en BOARD). */
  async perfilEdicion() { const { calibration } = await this.snapshot(); return profileSnapshot(calibration, this.profile); }
}
