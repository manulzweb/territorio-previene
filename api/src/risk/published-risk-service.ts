import { aggregateZones, calibrate, exportCsv, rank, simulate, type Changes, type RiskInput } from './risk-engine';
import { riskProfile, type RiskProfile } from './risk-profile';
/** Implement in the actual NestJS/Postgres adapter. Read edition + rows + aggregated households + provenance in one consistent snapshot. Never return draft/rejected/soft-deleted rows. */
export interface PublishedEdition { id: string; estado: 'publicada'; inmuebles: readonly RiskInput[] }
export interface PublishedEditionReader { getPublishedEdition(): Promise<PublishedEdition | null> }
/** Application service, intentionally independent of NestJS and the unknown SQL schema. Route authorization belongs to the host API. */
export class PublishedRiskService {
  constructor(private readonly reader: PublishedEditionReader, private readonly profile: RiskProfile = riskProfile) {}
  private async snapshot() {
    const edition=await this.reader.getPublishedEdition();
    if(!edition||edition.estado!=='publicada')throw new Error('NO_PUBLISHED_EDITION');
    const calibration=calibrate(edition.inmuebles,edition.id,this.profile);
    return {edition,calibration};
  }
  async results() {const {edition,calibration}=await this.snapshot();return rank(edition.inmuebles,calibration,this.profile);}
  async simulation(id:string,changes:Changes) {const {edition,calibration}=await this.snapshot();const input=edition.inmuebles.find(r=>r.id_inmueble===id);if(!input)throw new Error('PROPERTY_NOT_FOUND');return simulate(input,calibration,changes,this.profile);}
  async csv() {return exportCsv(await this.results());}
  async publicZones() {const {edition,calibration}=await this.snapshot();return aggregateZones(edition.inmuebles,rank(edition.inmuebles,calibration,this.profile),this.profile);}
}
