import { describe, expect, it } from "vitest";
import { toLevelMap } from "../../src/territory/pg-risk-level.adapter.js";
import {
  GROUPED_UNIT_CODE, MIN_PUBLIC_CELL, neighborhoodCode, NO_NEIGHBORHOOD_CODE,
} from "../../src/territory/public-aggregates.js";
import {
  highCriticalShare, levelDistribution, medianLevel, mergePolygons, toZoneFeatureProps, zoneStats,
} from "../../src/territory/territory.aggregation.js";
import type { RiskLevelPort, TerritoryDataPort } from "../../src/territory/territory.ports.js";
import { parseTerritorialLevel, TerritoryService } from "../../src/territory/territory.service.js";
import type { PropertyRecord, RiskLevel, ZoneFeatureRecord } from "../../src/territory/territory.types.js";

const square = (x: number) => ({ type: "Polygon", coordinates: [[[x, 0], [x + 1, 0], [x + 1, 1], [x, 0]]] });

const feature = (zoneId: string, element = "zona", level: string | null = "alta"): ZoneFeatureRecord => ({
  zoneId,
  geometry: element === "cauce" ? { type: "LineString", coordinates: [[0, 0], [1, 1]] } : square(zoneId.length),
  properties: {
    id_zona: zoneId, nombre_zona: `Zona ${zoneId}`, tipo_amenaza: "inundacion", fuente: "Desbordamiento",
    localidad: "Suroriente", barrios: "San Isidro, La Esperanza", umbral_lluvia_mm_h: 25, nivel_amenaza: level, elemento: element,
  },
});

let seq = 0;
const property = (zoneId: string | null, neighborhood: string | null, people = 3, vulnerable = 1): PropertyRecord => ({
  propertyId: `INM-${String(++seq).padStart(5, "0")}`, zoneId, neighborhood, people,
  childrenUnder5: vulnerable, olderAdults: vulnerable, peopleWithDisability: vulnerable,
});

/** ZA: 6 properties (2 low, 1 medium, 1 high, 2 critical); ZB: 3 properties; ZC: zone without properties. */
function fixture() {
  seq = 0;
  const za = [property("ZA", "San Isidro"), property("ZA", "San Isidro"), property("ZA", "San Isidro"),
    property("ZA", "La Esperanza"), property("ZA", "La Esperanza", 4, 2), property("ZA", "La Esperanza", 5, 0)];
  const zb = [property("ZB", "Villa"), property("ZB", "Villa"), property("ZB", null)];
  const properties = [...za, ...zb];
  const levels = new Map<string, RiskLevel>([
    [za[0].propertyId, "low"], [za[1].propertyId, "low"], [za[2].propertyId, "medium"], [za[3].propertyId, "high"],
    [za[4].propertyId, "critical"], [za[5].propertyId, "critical"],
    [zb[0].propertyId, "critical"], [zb[1].propertyId, "critical"], [zb[2].propertyId, "high"],
  ]);
  const features = [feature("ZA", "zona", "alta"), feature("ZA", "zona", "media"), feature("ZA", "cauce", null), feature("ZB"), feature("ZC")];
  return { properties, levels, features };
}

function service(opts: { published?: boolean; levels?: ReadonlyMap<string, RiskLevel> | null } = {}) {
  const f = fixture();
  const data: TerritoryDataPort = {
    publishedIngestionId: async () => (opts.published === false ? null : "00000000-0000-0000-0000-000000000001"),
    zoneFeatures: async () => f.features,
    properties: async () => f.properties,
  };
  const risk: RiskLevelPort = { levels: async () => (opts.levels === undefined ? f.levels : opts.levels) };
  return { svc: new TerritoryService(data, risk), ...f };
}

/** Collects every key at any depth of a JSON value. */
function keysDeep(value: unknown, out = new Set<string>()): Set<string> {
  if (Array.isArray(value)) value.forEach((v) => keysDeep(v, out));
  else if (value && typeof value === "object") {
    for (const [k, v] of Object.entries(value)) { out.add(k); keysDeep(v, out); }
  }
  return out;
}

describe("aggregation math", () => {
  it("level distribution sums to the properties with a risk result", () => {
    const { properties, levels } = fixture();
    const counts = levelDistribution(properties, levels);
    expect(counts).toEqual({ low: 2, medium: 1, high: 2, critical: 4 });
    expect(Object.values(counts).reduce((a, b) => a + b, 0)).toBe(levels.size);
  });
  it("ignores properties without a risk result", () => {
    const { properties } = fixture();
    expect(levelDistribution(properties, new Map([[properties[0].propertyId, "high"]]))).toEqual({ low: 0, medium: 0, high: 1, critical: 0 });
  });
  it("median level is not the max level (audit F-07)", () => {
    expect(medianLevel({ low: 2, medium: 1, high: 1, critical: 2 })).toBe("high");
    expect(medianLevel({ low: 3, medium: 1, high: 0, critical: 2 })).toBe("medium");
    expect(medianLevel({ low: 9, medium: 0, high: 0, critical: 1 })).toBe("low");
    expect(medianLevel({ low: 1, medium: 0, high: 0, critical: 1 })).toBe("critical");
    expect(medianLevel({ low: 0, medium: 0, high: 0, critical: 0 })).toBeNull();
  });
  it("high+critical share", () => {
    expect(highCriticalShare({ low: 2, medium: 1, high: 1, critical: 2 })).toBe(0.5);
    expect(highCriticalShare({ low: 1, medium: 1, high: 1, critical: 0 })).toBe(0.3333);
    expect(highCriticalShare({ low: 0, medium: 0, high: 0, critical: 0 })).toBeNull();
  });
  it("zone stats: people per level and vulnerable people in critical", () => {
    const { properties, levels } = fixture();
    const za = zoneStats(properties, levels).get("ZA");
    expect(za).toMatchObject({
      propertyCount: 6, people: 21,
      propertiesByLevel: { low: 2, medium: 1, high: 1, critical: 2 },
      peopleByLevel: { low: 6, medium: 3, high: 3, critical: 9 },
      highCriticalShare: 0.5,
      vulnerableInCritical: { childrenUnder5: 2, olderAdults: 2, peopleWithDisability: 2 },
    });
  });
  it("zone stats without risk keep counts and null risk fields", () => {
    const { properties } = fixture();
    expect(zoneStats(properties, null).get("ZB")).toEqual({
      propertyCount: 3, people: 9, propertiesByLevel: null, peopleByLevel: null, highCriticalShare: null, vulnerableInCritical: null,
    });
  });
  it("translates source zone keys and values to the contract", () => {
    expect(toZoneFeatureProps(feature("ZA", "cauce", null).properties, null)).toEqual({
      zoneId: "ZA", zoneName: "Zona ZA", hazardType: "flood", hazardLevel: null, element: "watercourse",
      locality: "Suroriente", hazardSource: "Desbordamiento", neighborhoods: ["San Isidro", "La Esperanza"], rainThresholdMmH: 25,
    });
    expect(toZoneFeatureProps({ zoneId: "ZD", zoneName: "D", hazardType: "wildfire", hazardLevel: "medium", element: "zone" }, null))
      .toMatchObject({ zoneId: "ZD", hazardType: "wildfire", hazardLevel: "medium", element: "zone" });
  });
  it("merges polygons and ignores lines", () => {
    expect(mergePolygons([square(1), { type: "LineString", coordinates: [] }])?.type).toBe("Polygon");
    expect(mergePolygons([square(1), square(2)])).toMatchObject({ type: "MultiPolygon", coordinates: [square(1).coordinates, square(2).coordinates] });
    expect(mergePolygons([null])).toBeNull();
  });
  it("risk level map accepts English and legacy values, rejects unknown", () => {
    expect(toLevelMap([{ property_id: "A", level: "critico" }, { property_id: "B", level: "high" }]))
      .toEqual(new Map([["A", "critical"], ["B", "high"]]));
    expect(() => toLevelMap([{ property_id: "A", level: "extremo" }])).toThrow(/Unknown level/);
    expect(toLevelMap([])).toBeNull();
  });
});

describe("GET /zones", () => {
  it("returns every feature with contract props and per-zone aggregates", async () => {
    const { svc } = service();
    const r = await svc.listZones();
    expect(r).toMatchObject({ type: "FeatureCollection", provenance: "calculated", riskAvailable: true });
    expect(r.features).toHaveLength(5);
    for (const f of r.features) {
      expect(f.type).toBe("Feature");
      for (const k of ["zoneId", "zoneName", "hazardType", "element"]) expect(f.properties).toHaveProperty(k);
    }
    const [zaHigh, zaMedium, watercourse, , zc] = r.features;
    expect(zaHigh.properties.propertiesByLevel).toEqual({ low: 2, medium: 1, high: 1, critical: 2 });
    expect(zaMedium.properties.propertyCount).toBe(6);
    expect(watercourse.properties).toMatchObject({ element: "watercourse", propertyCount: null, propertiesByLevel: null });
    expect(zc.properties).toMatchObject({ propertyCount: 0, propertiesByLevel: { low: 0, medium: 0, high: 0, critical: 0 }, highCriticalShare: null });
  });
  it("works without risk results: geometry and attributes, null aggregates, provenance flag", async () => {
    const { svc } = service({ levels: null });
    const r = await svc.listZones();
    expect(r).toMatchObject({ provenance: "synthetic_challenge", riskAvailable: false });
    expect(r.features[0].geometry?.type).toBe("Polygon");
    expect(r.features[0].properties).toMatchObject({ zoneId: "ZA", propertyCount: 6, propertiesByLevel: null, vulnerableInCritical: null });
  });
  it("409 NO_PUBLISHED_EDITION without a published edition", async () => {
    const { svc } = service({ published: false });
    await expect(svc.listZones()).rejects.toMatchObject({ status: 409, response: { code: "NO_PUBLISHED_EDITION" } });
  });
});

// ---------- Public aggregates ----------

const ED1 = "00000000-0000-0000-0000-0000000000a1";

/** Builds a service over an explicit cross-tab: entries are [zoneId, neighborhood, level, count]. */
function publicService(spec: Array<[string | null, string | null, RiskLevel, number]>, opts: { risk?: boolean; ingestionId?: () => string } = {}) {
  let n = 0;
  const properties: PropertyRecord[] = [];
  const levels = new Map<string, RiskLevel>();
  for (const [zoneId, neighborhood, level, count] of spec) {
    for (let i = 0; i < count; i++) {
      const propertyId = `INM-${String(++n).padStart(5, "0")}`;
      properties.push({ propertyId, zoneId, neighborhood, people: 4, childrenUnder5: 1, olderAdults: 1, peopleWithDisability: 1 });
      levels.set(propertyId, level);
    }
  }
  const zoneIds = [...new Set(spec.map(([z]) => z).filter((z): z is string => z !== null))];
  const calls = { properties: 0 };
  const data: TerritoryDataPort = {
    publishedIngestionId: async () => (opts.ingestionId ? opts.ingestionId() : ED1),
    zoneFeatures: async () => zoneIds.map((z) => feature(z)),
    properties: async () => { calls.properties++; return properties; },
  };
  const risk: RiskLevelPort = { levels: async () => (opts.risk === false ? null : levels) };
  return { svc: new TerritoryService(data, risk), properties, calls };
}

/** Every pairwise difference of published counts (all views) must be 0 or ≥ k. */
function expectNoSmallDifferences(counts: number[]) {
  for (const a of counts) for (const b of counts) {
    const d = Math.abs(a - b);
    expect(d === 0 || d >= MIN_PUBLIC_CELL, `|${a} - ${b}| = ${d}`).toBe(true);
  }
}

describe("GET /public/aggregates", () => {
  const FORBIDDEN_KEYS = ["propertyId", "householdId", "phone", "maskedPhone", "lat", "lon", "latitude", "longitude",
    "people", "childrenUnder5", "olderAdults", "peopleWithDisability", "members", "approxAddress", "cadastralCode"];

  it("H-1: a neighborhood crossing a suppressed zone cell cannot be differenced against the zone view", async () => {
    // Centro: 6 in ZA + 1 critical in ZB; Norte: 3 in ZB. Before the fix: Centro 7 − ZA 6 = the ZB property.
    const { svc } = publicService([["ZA", "Centro", "low", 6], ["ZB", "Centro", "critical", 1], ["ZB", "Norte", "low", 3]]);
    const zone = await svc.publicAggregates("zone");
    const hood = await svc.publicAggregates("neighborhood");
    expect(zone.units.map((u) => [u.code, u.propertyCount])).toEqual([["ZA", 5]]);
    expect(hood.units.map((u) => [u.code, u.propertyCount])).toEqual([["nbh-centro", 5]]);
    expect(hood.units[0].geometry).toEqual(feature("ZA").geometry); // ZB polygon not disclosed for Centro
    expectNoSmallDifferences([...zone.units, ...hood.units].map((u) => u.propertyCount));
  });

  it("H-1: with a grouped unit both views publish the same suppressed set, and no difference isolates < 5", async () => {
    const { svc } = publicService([
      ["ZA", "Centro", "low", 6], ["ZA", "Norte", "high", 7], ["ZB", "Centro", "critical", 1],
      ["ZB", "Norte", "medium", 3], ["ZC", "Sur", "critical", 2], ["ZC", "Centro", "low", 5],
    ]);
    const zone = await svc.publicAggregates("zone");
    const hood = await svc.publicAggregates("neighborhood");
    const grouped = (r: typeof zone) => r.units.find((u) => u.code === GROUPED_UNIT_CODE);
    expect(grouped(zone)?.propertyCount).toBe(5);
    expect(grouped(hood)?.propertyCount).toBe(5);
    expect(grouped(zone)?.geometry).toBeNull(); // M-2
    const sum = (r: typeof zone) => r.units.reduce((s, u) => s + u.propertyCount, 0);
    expect(sum(zone)).toBe(sum(hood));
    expectNoSmallDifferences([...zone.units, ...hood.units].filter((u) => u.code !== GROUPED_UNIT_CODE).map((u) => u.propertyCount));
    // Both views use the same rounded cross-tab cells.
    expect(Object.fromEntries(zone.units.map((u) => [u.code, u.propertyCount]))).toEqual({ ZA: 10, ZC: 5, grouped: 5 });
    expect(Object.fromEntries(hood.units.map((u) => [u.code, u.propertyCount]))).toEqual({ "nbh-centro": 10, "nbh-norte": 5, grouped: 5 });
  });

  it("H-1: neighborhood view with a whole zone suppressed discloses neither its polygon nor its levels", async () => {
    // Z1: Centro 10, Norte 10. Z22: Centro 2 critical + Norte 2 critical (zone of 4: suppressed, group < 5 dropped).
    const { svc } = publicService([
      ["Z1", "Centro", "low", 10], ["Z1", "Norte", "low", 5], ["Z1", "Norte", "high", 5],
      ["Z22", "Centro", "critical", 2], ["Z22", "Norte", "critical", 2],
    ]);
    const zone = await svc.publicAggregates("zone");
    const hood = await svc.publicAggregates("neighborhood");
    expect(zone.units.map((u) => u.code)).toEqual(["Z1"]);
    expect(hood.units.map((u) => [u.code, u.propertyCount])).toEqual([["nbh-centro", 10], ["nbh-norte", 10]]);
    const z22 = JSON.stringify(feature("Z22").geometry?.coordinates);
    for (const u of hood.units) {
      expect(u.geometry).toEqual(feature("Z1").geometry);
      expect(JSON.stringify(u.geometry)).not.toContain(z22);
    }
    // The 4 critical Z22 properties are not in any published distribution.
    expect(hood.units.map((u) => u.propertiesByLevel.critical)).toEqual([null, null]);
    expect(hood.units[0]).toMatchObject({ level: "low", highCriticalShare: null });
    const total = (r: typeof zone) => r.units.reduce((s, u) => s + u.propertyCount, 0);
    expect(total(hood)).toBe(total(zone));
  });

  it("H-1: level distributions and shares cannot be differenced to isolate one property", async () => {
    // Centro: 5 low + 5 high in Z1, and 4 low + 1 critical in Z2. Z1 holds only Centro. Before the fix:
    // round(share × count) for Centro (0.4 × 15 = 6) minus Z1 (0.5 × 10 = 5) = 1 high/critical in Centro ∩ Z2.
    const { svc } = publicService([
      ["Z1", "Centro", "low", 5], ["Z1", "Centro", "high", 5],
      ["Z2", "Centro", "low", 4], ["Z2", "Centro", "critical", 1], ["Z2", "Sur", "low", 5],
    ]);
    const zone = await svc.publicAggregates("zone");
    const hood = await svc.publicAggregates("neighborhood");
    const z1 = zone.units.find((u) => u.code === "Z1")!;
    const centro = hood.units.find((u) => u.code === "nbh-centro")!;
    const implied = (u: typeof z1) => Math.round((u.highCriticalShare ?? 0) * u.propertyCount);
    expect(implied(centro) - implied(z1)).not.toBe(1);
    expect(implied(centro) - implied(z1)).toBeLessThanOrEqual(0);
    // Every published figure is a multiple of 5 and units are additive over the same rounded cells.
    for (const u of [...zone.units, ...hood.units]) {
      expect(u.propertyCount % MIN_PUBLIC_CELL).toBe(0);
      for (const v of Object.values(u.propertiesByLevel)) if (v !== null) expect(v % MIN_PUBLIC_CELL).toBe(0);
    }
    expect(centro.propertiesByLevel.critical).toBeNull();
    const sum = (r: typeof zone) => r.units.reduce((s, u) => s + u.propertyCount, 0);
    expect(sum(zone)).toBe(sum(hood));
  });

  it("H-1: per-level differences between any two units are sums of rounded cells (multiples of 5)", async () => {
    const { svc } = publicService([
      ["ZA", "Centro", "low", 7], ["ZA", "Centro", "critical", 6], ["ZA", "Norte", "high", 8], ["ZA", "Norte", "low", 3],
      ["ZB", "Centro", "medium", 9], ["ZB", "Centro", "critical", 2], ["ZB", "Norte", "low", 12], ["ZC", "Sur", "critical", 3],
    ]);
    const units = [...(await svc.publicAggregates("zone")).units, ...(await svc.publicAggregates("neighborhood")).units];
    for (const a of units) for (const b of units) {
      for (const l of ["low", "medium", "high", "critical"] as const) {
        const x = a.propertiesByLevel[l];
        const y = b.propertiesByLevel[l];
        if (x !== null && y !== null && x !== y) expect(Math.abs(x - y)).toBeGreaterThanOrEqual(MIN_PUBLIC_CELL);
      }
    }
  });

  it("drops the grouped unit when it has fewer than 5 properties", async () => {
    const { svc } = publicService([["ZA", "Centro", "low", 5], ["ZB", "Centro", "critical", 4]]);
    const zone = await svc.publicAggregates("zone");
    expect(zone.units.map((u) => u.code)).toEqual(["ZA"]);
  });

  it("M-1: homogeneous units disclose no exact distribution", async () => {
    const { svc } = publicService([["ZA", "Centro", "critical", 5]]);
    const [unit] = (await svc.publicAggregates("zone")).units;
    expect(unit).toMatchObject({ level: "critical", propertyCount: 5, highCriticalShare: null,
      propertiesByLevel: { low: null, medium: null, high: null, critical: null } });
  });

  it("M-1: counts 1–4 and near-total counts are masked, others rounded to 5", async () => {
    const { svc } = publicService([["ZA", "Centro", "low", 11], ["ZA", "Centro", "medium", 3], ["ZA", "Centro", "high", 2], ["ZA", "Centro", "critical", 6]]);
    const [unit] = (await svc.publicAggregates("zone")).units;
    // Rounded cell: low 10, medium 5, high 0, critical 5. Medium (exact 3) and high (exact 2) stay masked.
    expect(unit.propertiesByLevel).toEqual({ low: 10, medium: null, high: null, critical: 5 });
    expect(unit.highCriticalShare).toBe(0.3); // rounded 5 / 20 (exact 8 / 22 is never published)
    expect(unit.level).toBe("medium"); // upper median of the rounded distribution
    // Near-total counts are masked too: 27 low + 3 high → low has a complement < 5.
    const { svc: near } = publicService([["ZA", "Centro", "low", 27], ["ZA", "Centro", "high", 3]]);
    const [n] = (await near.publicAggregates("zone")).units;
    expect(n.propertiesByLevel).toEqual({ low: null, medium: null, high: null, critical: null });
    expect(n.highCriticalShare).toBeNull();
  });

  it("L-2: neighborhood codes are unique and deterministic", async () => {
    expect(neighborhoodCode("Villa del Sol Ñ (Sector 2)")).toBe("nbh-villa-del-sol-n-sector-2");
    expect(neighborhoodCode("San José")).toBe(neighborhoodCode("san jose"));
    expect(neighborhoodCode("Grouped")).not.toBe(GROUPED_UNIT_CODE);
    expect(neighborhoodCode(null)).toBe(NO_NEIGHBORHOOD_CODE);
    expect(neighborhoodCode("Sin dato")).toBe(NO_NEIGHBORHOOD_CODE);
    const { svc } = publicService([["ZA", "San José", "low", 3], ["ZA", "san jose", "low", 3], ["ZA", null, "low", 5], ["ZA", "Sin dato", "low", 1]]);
    const hood = await svc.publicAggregates("neighborhood");
    const codes = hood.units.map((u) => u.code);
    expect(new Set(codes).size).toBe(codes.length);
    expect(hood.units.map((u) => [u.code, u.name, u.propertyCount])).toEqual([["nbh-san-jose", "san jose", 5], ["no-data", "Sin dato", 5]]);
  });

  it("never exposes property ids, household data or individual coordinates", async () => {
    const { svc, properties } = publicService([["ZA", "Centro", "low", 6], ["ZB", "Norte", "critical", 7], ["ZC", "Sur", "high", 2], ["ZD", "Sur", "low", 4]]);
    for (const level of ["zone", "neighborhood"] as const) {
      const r = await svc.publicAggregates(level);
      const keys = keysDeep(r);
      for (const k of FORBIDDEN_KEYS) expect(keys.has(k), `key ${k}`).toBe(false);
      const unitKeys = new Set(r.units.flatMap((u) => Object.keys(u)));
      expect([...unitKeys].sort()).toEqual(["code", "geometry", "highCriticalShare", "level", "name", "propertiesByLevel", "propertyCount"]);
      const json = JSON.stringify(r);
      for (const p of properties) expect(json).not.toContain(p.propertyId);
    }
  });

  it("M-4: without risk results answers 503 RISK_UNAVAILABLE (level is required)", async () => {
    const { svc } = publicService([["ZA", "Centro", "low", 6]], { risk: false });
    await expect(svc.publicAggregates("zone")).rejects.toMatchObject({ status: 503, response: { code: "RISK_UNAVAILABLE" } });
  });

  it("M-3: caches per published edition and invalidates when it changes", async () => {
    let id = ED1;
    const { svc, calls } = publicService([["ZA", "Centro", "low", 6]], { ingestionId: () => id });
    const first = await svc.publicAggregates("zone");
    expect(await svc.publicAggregates("zone")).toBe(first);
    expect(calls.properties).toBe(1);
    await svc.publicAggregates("neighborhood");
    expect(calls.properties).toBe(2);
    id = "00000000-0000-0000-0000-0000000000a2";
    expect(await svc.publicAggregates("zone")).not.toBe(first);
    expect(calls.properties).toBe(3);
  });

  it("409 NO_PUBLISHED_EDITION without a published edition", async () => {
    const { svc } = service({ published: false });
    await expect(svc.publicAggregates("zone")).rejects.toMatchObject({ status: 409, response: { code: "NO_PUBLISHED_EDITION" } });
  });

  it("validates territorialLevel (default zone, 400 VALIDATION_ERROR otherwise)", () => {
    expect(parseTerritorialLevel(undefined)).toBe("zone");
    expect(parseTerritorialLevel("neighborhood")).toBe("neighborhood");
    expect(() => parseTerritorialLevel("barrio")).toThrowError(expect.objectContaining({ status: 400, response: expect.objectContaining({ code: "VALIDATION_ERROR" }) }));
  });
});

describe("zone features edge cases (L-6)", () => {
  it("drops features without zoneId and defaults element from the geometry", async () => {
    const features: ZoneFeatureRecord[] = [
      { zoneId: null, geometry: square(1), properties: {} },
      { zoneId: "ZL", geometry: { type: "LineString", coordinates: [[0, 0], [1, 1]] }, properties: { id_zona: "ZL" } },
    ];
    const data: TerritoryDataPort = { publishedIngestionId: async () => ED1, zoneFeatures: async () => features, properties: async () => [] };
    const r = await new TerritoryService(data, { levels: async () => null }).listZones();
    expect(r.features.map((f) => [f.properties.zoneId, f.properties.element])).toEqual([["ZL", "watercourse"]]);
  });
});
