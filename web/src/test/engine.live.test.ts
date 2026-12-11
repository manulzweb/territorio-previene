/**
 * Live checks against a running API with the official sample published (no recorded data).
 *   LIVE_API_URL=http://localhost:3020/api LIVE_ORIGIN=http://localhost:3021 \
 *   LIVE_EMAIL=planner@… LIVE_PASSWORD=… pnpm test:live
 */
import { beforeAll, describe, expect, it } from 'vitest';

const API = process.env.LIVE_API_URL;
const ORIGIN = process.env.LIVE_ORIGIN ?? 'http://localhost:3021';
let cookie = '';

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: { origin: ORIGIN, cookie, ...(body ? { 'content-type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : null,
  });
  if (!res.ok) throw new Error(`${method} ${path} → ${res.status} ${await res.text()}`);
  return (await res.json()) as T;
}

type Counts = { low: number; medium: number; high: number; critical: number };

describe.skipIf(!API)('risk engine OFICIAL-1 over the official sample (live API)', () => {
  beforeAll(async () => {
    const res = await fetch(`${API}/auth/sign-in/email`, {
      method: 'POST',
      headers: { origin: ORIGIN, 'content-type': 'application/json' },
      body: JSON.stringify({ email: process.env.LIVE_EMAIL, password: process.env.LIVE_PASSWORD }),
    });
    expect(res.status).toBe(200);
    cookie = res.headers
      .getSetCookie()
      .map((c) => c.split(';')[0])
      .join('; ');
  });

  it('serves the 910 properties of the published matrix-cuts baseline', async () => {
    const fc = await call<{
      total: number;
      features: { properties: { level: keyof Counts; rank: number } }[];
    }>('GET', '/properties?limit=1000');
    expect(fc.total).toBe(910);
    const c: Counts = { low: 0, medium: 0, high: 0, critical: 0 };
    for (const f of fc.features) c[f.properties.level] += 1;
    expect(c).toEqual({ low: 189, medium: 388, high: 244, critical: 89 });
    const ind = await call<{ propertiesByLevel: Counts }>('GET', '/indicators');
    expect(ind.propertiesByLevel).toEqual(c);
  });

  it('explains a property and simulates a measure on it', async () => {
    const top = await call<{ features: { properties: { propertyId: string } }[] }>(
      'GET',
      '/properties?level=critical&limit=1',
    );
    const id = top.features[0]!.properties.propertyId;
    const d = await call<{ level: string; contributions: unknown[]; components: Record<string, number> }>(
      'GET',
      `/properties/${id}`,
    );
    expect(d.level).toBe('critical');
    expect(d.contributions.length).toBeGreaterThan(0);
    const sim = await call<{ label: string; levelBefore: string; levelAfter: string; scoreAfter: number }>(
      'POST',
      `/properties/${id}/simulation`,
      { factors: { exposure: 0 } },
    );
    expect(sim).toMatchObject({
      label: 'simulated_scenario',
      levelBefore: 'critical',
      levelAfter: 'low',
      scoreAfter: 0,
    });
  });

  it('simulates the plan and projects the reduction target', async () => {
    const r = await call<{
      label: string;
      zones: unknown[];
      levelCountsBefore: Counts;
      levelCountsAfter: Counts;
      summary: { target: { criticalBefore: number; criticalAfter: number } };
    }>('POST', '/simulations', {
      factors: { hazard: 0.6, physicalVulnerability: 0.5 },
    });
    expect(r.label).toBe('hypothetical_simulation');
    expect(r.levelCountsBefore.critical).toBe(89);
    expect(r.summary.target.criticalBefore).toBe(89);
    expect(r.levelCountsAfter.critical).toBe(r.summary.target.criticalAfter);
    expect(r.levelCountsAfter.critical).toBeLessThan(89);
  });

  it('public aggregates never expose property ids', async () => {
    const res = await fetch(`${API}/public/aggregates?territorialLevel=zone`);
    const text = await res.text();
    expect(res.status).toBe(200);
    expect(text).not.toMatch(/INM-\d+|HOG-\d+/);
  });
});
