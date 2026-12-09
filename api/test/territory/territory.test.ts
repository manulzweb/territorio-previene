import { describe, expect, it } from "vitest";
import { toLevelMap } from "../../src/territory/pg-risk-level.adapter.js";
import {
  GROUPED_UNIT_CODE, highCriticalShare, levelDistribution, medianLevel, mergePolygons, MIN_PUBLIC_CELL,
  neighborhoodCode, toZoneFeatureProps, zoneStats,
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
  it("neighborhood codes are URL safe", () => {
    expect(neighborhoodCode("Villa del Sol Ñ (Sector 2)")).toBe("villa-del-sol-n-sector-2");
  });
  it("risk level map accepts English and legacy values, rejects unknown", () => {
    expect(toLevelMap([{ property_id: "A", level: "critico" }, { property_id: "B", level: "high" }]))
      .toEqual(new Map([["A", "critical"], ["B", "high"]]));
    expect(toLevelMap([{ property_id: "A", level: "extremo" }])).toBeNull();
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

describe("GET /public/aggregates", () => {
  const FORBIDDEN_KEYS = ["propertyId", "householdId", "phone", "maskedPhone", "lat", "lon", "latitude", "longitude",
    "people", "childrenUnder5", "olderAdults", "peopleWithDisability", "members", "approxAddress", "cadastralCode"];

  it("zone level: suppresses cells with fewer than 5 properties (k-anonymity)", async () => {
    const { svc } = service();
    const r = await svc.publicAggregates("zone");
    expect(r.territorialLevel).toBe("zone");
    expect(r.units.map((u) => u.code)).toEqual(["ZA"]); // ZB (3) + ZC (0) = 3 < 5: dropped
    expect(r.suppressedUnitCount).toBe(2);
    for (const u of r.units) expect(u.propertyCount).toBeGreaterThanOrEqual(MIN_PUBLIC_CELL);
    expect(r.units[0]).toMatchObject({
      name: "Zona ZA", level: "high", propertyCount: 6, highCriticalShare: 0.5,
      propertiesByLevel: { low: 2, medium: 1, high: 1, critical: 2 }, geometry: { type: "MultiPolygon" },
    });
  });
  it("neighborhood level: small cells are grouped when the group reaches 5", async () => {
    const { svc } = service();
    const r = await svc.publicAggregates("neighborhood");
    // La Esperanza 3, San Isidro 3, Villa 2, Sin dato 1: all < 5 → one grouped unit with 9.
    expect(r.units).toHaveLength(1);
    expect(r.units[0]).toMatchObject({ code: GROUPED_UNIT_CODE, propertyCount: 9, propertiesByLevel: { low: 2, medium: 1, high: 2, critical: 4 } });
    expect(r.suppressedUnitCount).toBe(4);
  });
  it("level distribution of every unit sums to its scored properties", async () => {
    const { svc } = service();
    const r = await svc.publicAggregates("zone");
    for (const u of r.units) {
      const sum = Object.values(u.propertiesByLevel ?? {}).reduce((a, b) => a + b, 0);
      expect(sum).toBe(u.propertyCount);
    }
  });
  it("never exposes property ids, household data or individual coordinates", async () => {
    const { svc, properties } = service();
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
  it("works without risk results: counts only, null levels, provenance flag", async () => {
    const { svc } = service({ levels: null });
    const r = await svc.publicAggregates("zone");
    expect(r).toMatchObject({ provenance: "synthetic_challenge", riskAvailable: false });
    expect(r.units[0]).toMatchObject({ code: "ZA", propertyCount: 6, level: null, propertiesByLevel: null, highCriticalShare: null });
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
