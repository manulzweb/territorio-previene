import { readFileSync } from "node:fs";
import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PgRiskLevelAdapter, RISK_RESULT } from "../../src/territory/pg-risk-level.adapter.js";
import { PgTerritoryDataAdapter } from "../../src/territory/pg-territory-data.adapter.js";
import { TerritoryService } from "../../src/territory/territory.service.js";

/**
 * Integration run against a throwaway Postgres (only when TERRITORY_PG_URL is set). Applies api/sql/001 as
 * on develop and creates `risk_result` as a test fixture only (the real migration belongs to codex-risk).
 */
const url = process.env.TERRITORY_PG_URL;
const ED = "11111111-1111-1111-1111-111111111111";
const OLD = "22222222-2222-2222-2222-222222222222";

describe.skipIf(!url)("territory against Postgres (legacy 001 schema)", () => {
  let pool: Pool;
  let svc: TerritoryService;

  beforeAll(async () => {
    // generous timeout: first connection to a freshly started container can be slow
    pool = new Pool({ connectionString: url });
    await pool.query("DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
    await pool.query(readFileSync(new URL("../../sql/001_ediciones.sql", import.meta.url), "utf8"));
    await pool.query(`INSERT INTO ingesta (id, estado, creada_por) VALUES ($1,'publicada','t'), ($2,'reemplazada','t')`, [ED, OLD]);
    const poly = { type: "Polygon", coordinates: [[[0, 0], [1, 0], [1, 1], [0, 0]]] };
    const feat = (z: string, el: string) => JSON.stringify({ type: "Feature", geometry: el === "cauce" ? { type: "LineString", coordinates: [[0, 0], [1, 1]] } : poly,
      properties: { id_zona: z, nombre_zona: `Zona ${z}`, tipo_amenaza: "deslizamiento", nivel_amenaza: "alta", umbral_lluvia_mm_h: 30, elemento: el } });
    for (const [ing, z, el] of [[ED, "ZA", "zona"], [ED, "ZA", "cauce"], [ED, "ZB", "zona"], [OLD, "ZX", "zona"]]) {
      await pool.query("INSERT INTO zona_elemento (ingesta_id,id_zona,geometria_tipo,feature) VALUES ($1,$2,'Polygon',$3)", [ing, z, feat(z, el)]);
    }
    for (let i = 1; i <= 8; i++) {
      const zone = i <= 6 ? "ZA" : "ZB";
      await pool.query(
        "INSERT INTO inmueble (ingesta_id,id_inmueble,id_zona,barrio,num_personas,datos,deleted_at) VALUES ($1,$2,$3,'Centro',$4,$5,$6)",
        [ED, `INM-${i}`, zone, i, JSON.stringify({ menores_5: "1", adultos_mayores: "0", personas_discapacidad: "1" }), i === 8 ? new Date() : null],
      );
    }
  }, 120_000);
  afterAll(async () => { await pool?.end(); });

  it("works without the risk_result table", async () => {
    svc = new TerritoryService(new PgTerritoryDataAdapter(pool), new PgRiskLevelAdapter(pool));
    const zones = await svc.listZones();
    expect(zones).toMatchObject({ riskAvailable: false, provenance: "synthetic_challenge" });
    expect(zones.features.map((f) => f.properties.zoneId)).toEqual(["ZA", "ZA", "ZB"]); // replaced edition excluded
    expect(zones.features[0].properties).toMatchObject({ hazardType: "landslide", hazardLevel: "high", propertyCount: 6, people: 21, propertiesByLevel: null });
    expect(zones.features[2].properties).toMatchObject({ propertyCount: 1 }); // soft-deleted INM-8 excluded
  });

  it("reads risk_result and aggregates", async () => {
    const t = RISK_RESULT;
    await pool.query(`CREATE TABLE ${t.table} (${t.ingestionId} uuid, ${t.methodId} text, ${t.propertyId} text, ${t.level} text, ${t.deletedAt} timestamptz)`);
    const levels = ["low", "low", "medium", "high", "critical", "critical", "critical"];
    for (let i = 1; i <= 7; i++) {
      await pool.query(`INSERT INTO ${t.table} VALUES ($1,'OFICIAL-1',$2,$3,NULL)`, [ED, `INM-${i}`, levels[i - 1]]);
    }
    await pool.query(`INSERT INTO ${t.table} VALUES ($1,'OFICIAL-1','INM-1','critical',now())`, [ED]); // soft-deleted duplicate
    const zones = await svc.listZones();
    expect(zones.riskAvailable).toBe(true);
    expect(zones.features[0].properties).toMatchObject({
      propertiesByLevel: { low: 2, medium: 1, high: 1, critical: 2 }, highCriticalShare: 0.5,
      vulnerableInCritical: { childrenUnder5: 2, olderAdults: 0, peopleWithDisability: 2 },
    });
    const pub = await svc.publicAggregates("zone");
    expect(pub.units.map((u) => [u.code, u.propertyCount, u.level])).toEqual([["ZA", 6, "high"]]);
    expect(JSON.stringify(pub)).not.toContain("INM-");
    const hood = await svc.publicAggregates("neighborhood");
    expect(hood.units).toMatchObject([{ code: "centro", name: "Centro", propertyCount: 7, level: "high" }]);
  });

  it("409 when no edition is published", async () => {
    await pool.query("UPDATE ingesta SET estado = 'reemplazada' WHERE id = $1", [ED]);
    await expect(svc.publicAggregates("zone")).rejects.toMatchObject({ status: 409 });
  });
});
