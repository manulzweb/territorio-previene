import { legacyRiskProfile, vulnerabilityBalancedRiskProfile } from '../../src/risk/risk-profile.js';
import { describe, expect, it } from 'vitest';
import { calibrate, profileSnapshot, rank, type Calibration, type ProfileSnapshot } from '../../src/risk/risk-engine.js';
import { toStored, type StoredRiskResult } from '../../src/risk/risk-api.mapper.js';
import type { EditionSnapshot, ListedProperty, PropertyFilter, PublishedEditionReader, RiskResultStore } from '../../src/risk/risk.ports.js';
import { RiskService } from '../../src/risk/risk.service.js';
import { decodeCursor } from '../../src/risk/property.presenter.js';
import { sampleInputs, sampleProperties } from './sample.js';

const ID = '00000000-0000-4000-8000-000000000001';
const dataById = new Map(sampleProperties.map(p => [String(p.id_inmueble), p]));

/** In-memory store with the semantics of PgRiskResultStore (upsert + soft delete of stale rows). */
class MemoryStore implements RiskResultStore {
  calibrations = new Map<string, Calibration>();
  results = new Map<string, Map<string, StoredRiskResult & { deleted: boolean }>>();
  saves = 0;
  async saveEdition(cal: Calibration, _profile: ProfileSnapshot, rows: readonly StoredRiskResult[]): Promise<void> {
    this.saves++;
    this.calibrations.set(cal.edicionId, JSON.parse(JSON.stringify(cal)) as Calibration);
    const current = this.results.get(cal.edicionId) ?? new Map();
    const ids = new Set(rows.map(r => r.propertyId));
    for (const [id, r] of current) if (!ids.has(id)) r.deleted = true;
    for (const r of rows) current.set(r.propertyId, { ...r, deleted: false });
    this.results.set(cal.edicionId, current);
  }
  async loadCalibration(id: string): Promise<Calibration | null> { return this.calibrations.get(id) ?? null; }
  private live(id: string): StoredRiskResult[] {
    return [...(this.results.get(id)?.values() ?? [])].filter(r => !r.deleted).sort((a, b) => a.rank - b.rank);
  }
  async listProperties(id: string, _m: string, f: PropertyFilter): Promise<{ rows: ListedProperty[]; total: number }> {
    const all = this.live(id).map((result): ListedProperty => {
      const d = dataById.get(result.propertyId) ?? {};
      return { result, zoneId: String(d.id_zona), neighborhood: String(d.barrio), locality: String(d.localidad), hazardType: String(d.tipo_amenaza),
        people: Number(d.num_personas), latitude: Number(d.latitud), longitude: Number(d.longitud) };
    }).filter(l => (f.zoneId === undefined || l.zoneId === f.zoneId) && (f.level === undefined || l.result.level === f.level));
    return { total: all.length, rows: all.filter(l => f.afterRank === undefined || l.result.rank > f.afterRank).slice(0, f.limit) };
  }
  async getProperty(id: string, _m: string, propertyId: string) {
    const result = this.live(id).find(r => r.propertyId === propertyId);
    return result ? { result, data: dataById.get(propertyId) ?? {} } : null;
  }
  async allResults(id: string): Promise<StoredRiskResult[]> { return this.live(id); }
}

function setup(edition: EditionSnapshot | null = { ingestionId: ID, status: 'published', properties: sampleInputs() }) {
  const reader: PublishedEditionReader = {
    publishedIngestionId: async () => (edition?.status === 'published' ? edition.ingestionId : null),
    readEdition: async (id: string) => (edition && id === edition.ingestionId ? edition : null),
  };
  const store = new MemoryStore();
  return { store, service: new RiskService(reader, store), edition };
}

describe('RiskService.computeIngestion', () => {
  it('persists the whole edition and is idempotent', async () => {
    const { store, service } = setup();
    const first = await service.computeIngestion(ID);
    expect(first).toMatchObject({ ingestionId: ID, methodId: 'OFICIAL-1', revision: '1.3.0-calibrated-cuts', propertyCount: 910, eRef: 11,
      propertiesByLevel: { low: 126, medium: 520, high: 175, critical: 89 } });
    const before = await store.allResults(ID);
    expect(await service.computeIngestion(ID)).toEqual(first);
    expect(await store.allResults(ID)).toEqual(before);
    expect(store.saves).toBe(2);
  });

  it('rejects unknown, failed or rejected editions', async () => {
    await expect(setup().service.computeIngestion('missing')).rejects.toMatchObject({ status: 404, response: { code: 'NOT_FOUND' } });
    const rejected = setup({ ingestionId: ID, status: 'rejected', properties: sampleInputs() });
    await expect(rejected.service.computeIngestion(ID)).rejects.toMatchObject({ status: 409, response: { code: 'CONFLICT' } });
  });
});

describe('RiskService routes', () => {
  it('409 NO_PUBLISHED_EDITION without a published edition', async () => {
    const { service } = setup(null);
    await expect(service.listProperties({})).rejects.toMatchObject({ status: 409, response: { code: 'NO_PUBLISHED_EDITION' } });
    await expect(service.resultsCsv()).rejects.toMatchObject({ status: 409 });
  });

  it('503 RISK_UNAVAILABLE when the published edition has not been computed', async () => {
    await expect(setup().service.getProperty('INM-00001')).rejects.toMatchObject({ status: 503, response: { code: 'RISK_UNAVAILABLE' } });
  });

  it('409 INCONSISTENT_RISK_PROFILE when the stored calibration has another revision', async () => {
    const { service, store } = setup();
    await service.computeIngestion(ID);
    const cal = store.calibrations.get(ID);
    if (cal) store.calibrations.set(ID, { ...cal, revision: '1.0.0-draft' });
    await expect(service.listProperties({})).rejects.toMatchObject({ status: 409, response: { code: 'INCONSISTENT_RISK_PROFILE' } });
  });

  it.each([legacyRiskProfile, vulnerabilityBalancedRiskProfile])('serves and simulates a published $revision edition', async (profile) => {
    const { service, store } = setup();
    const inputs = sampleInputs();
    const legacy = calibrate(inputs, ID, profile);
    const rows = rank(inputs, legacy, profile).map(result => toStored(result, profile));
    await store.saveEdition(legacy, profileSnapshot(legacy, profile), rows);
    const top = rows[0]!;
    expect((await service.getProperty(top.propertyId)).revision).toBe(profile.revision);
    const result = await service.simulateProperty(top.propertyId, { factors: { exposure: 0 } });
    expect(result.unclippedScoreBefore).toBeCloseTo(top.unclippedScore);
    expect(result.scoreAfter).toBe(0);
  });

  it('400 VALIDATION_ERROR on invalid filters or factors', async () => {
    const { service } = setup();
    await service.computeIngestion(ID);
    await expect(service.listProperties({ level: 'critico' })).rejects.toMatchObject({ status: 400, response: { code: 'VALIDATION_ERROR' } });
    await expect(service.simulateProperty('INM-00001', { factors: { exposure: 2 } })).rejects.toMatchObject({ status: 400 });
  });

  it('pages the GeoJSON by rank with an opaque cursor', async () => {
    const { service } = setup();
    await service.computeIngestion(ID);
    const page1 = await service.listProperties({ level: 'critical', limit: '50' });
    expect(page1).toMatchObject({ type: 'FeatureCollection', total: 89, methodId: 'OFICIAL-1', provenance: 'synthetic_challenge' });
    expect(page1.features).toHaveLength(50);
    expect(page1.nextCursor).not.toBeNull();
    const page2 = await service.listProperties({ level: 'critical', limit: '50', cursor: page1.nextCursor ?? '' });
    expect(page2.features).toHaveLength(39);
    expect(page2.nextCursor).toBeNull();
    expect(page2.features[0].properties.rank).toBeGreaterThan(page1.features[49].properties.rank);
    expect(decodeCursor(page1.nextCursor ?? '')).toBe(page1.features[49].properties.rank);
    const f = page1.features[0];
    expect(f.geometry.type).toBe('Point');
    expect(f.properties).toMatchObject({ rank: 1, level: 'critical', score: 100 });
    expect(['flood', 'landslide', 'wildfire']).toContain(f.properties.hazardType);
  });

  it('detail exposes components, contributions of A, VF, VS and E, flags and variables', async () => {
    const { service } = setup();
    await service.computeIngestion(ID);
    const imputedId = sampleInputs().find(i => i.material_predominante === 'Sin dato')?.id_inmueble ?? '';
    const d = await service.getProperty(imputedId);
    expect(d.flags).toContain('imputed_data');
    expect(d.variables).toContainEqual({ name: 'material_predominante', value: 'Sin dato', nature: 'imputed' });
    expect(new Set(d.contributions.map(c => c.component))).toEqual(new Set(['hazard', 'physicalVulnerability', 'socialVulnerability', 'exposure']));
    expect(d.referenceScore + d.contributions.reduce((a, c) => a + c.contribution, 0)).toBeCloseTo(d.score, 8);
    await expect(service.getProperty('INM-99999')).rejects.toMatchObject({ status: 404 });
  });

  it('simulation keeps the edition calibration and shows reduction on saturated properties', async () => {
    const { service, store } = setup();
    await service.computeIngestion(ID);
    const [top] = await store.allResults(ID);
    expect(top.score).toBe(100);
    const s = await service.simulateProperty(top.propertyId, { factors: { physicalVulnerability: 0.95 } });
    expect(s).toMatchObject({ label: 'simulated_scenario', scoreBefore: 100, levelBefore: 'critical' });
    expect(s.unclippedScoreBefore).toBeCloseTo(top.unclippedScore, 10);
    expect(s.unclippedScoreAfter).toBeLessThan(s.unclippedScoreBefore);
    const relocated = await service.simulateProperty(top.propertyId, { factors: { exposure: 0 } });
    expect(relocated).toMatchObject({ scoreAfter: 0, levelAfter: 'low', levelDrops: true });
    expect(relocated.componentsAfter.exposure).toBe(0);
    const identity = await service.simulateProperty(top.propertyId, {});
    expect(identity.unclippedScoreAfter).toBe(identity.unclippedScoreBefore);
  });

  it('scores 0 a property without people (no human exposure)', async () => {
    const { service, store } = setup();
    await service.computeIngestion(ID);
    const empty = sampleInputs().find(i => i.num_personas === 0);
    if (empty) {
      const r = (await store.allResults(ID)).find(x => x.propertyId === empty.id_inmueble);
      expect(r).toMatchObject({ score: 0, level: 'low', components: { exposure: 0, socialVulnerability: 0 } });
    }
  });

  it('CSV keeps the official header', async () => {
    const { service } = setup();
    await service.computeIngestion(ID);
    expect((await service.resultsCsv()).split('\n')[0]).toMatch(/^id_inmueble,puntaje,nivel,posicion,/);
  });
});
