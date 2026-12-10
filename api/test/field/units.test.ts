import { describe, expect, it } from "vitest";
import { deriveAction, entityFromParams } from "../../src/audit/audit.interceptor.js";
import { auditCsv, csvCell, parseAuditFilters } from "../../src/audit/audit.service.js";
import { decide, parseCheck, parseRecord } from "../../src/consent/consent.service.js";
import { distanceMeters, isLocationMismatch } from "../../src/field/geo.js";
import { InvalidImageError, sanitizeImage, sniffImage } from "../../src/field/image.js";
import { parseNewVisit, visitReason } from "../../src/field/visits.service.js";
import { buildPlan } from "../../src/plan/plan.engine.js";
import { buildZoneReportModel } from "../../src/reports/zone-report.model.js";
import { renderAllZonesReport, renderZoneReport } from "../../src/reports/zone-report.pdf.js";
import { CRITICAL, HIGH, LOW, MEDIUM, edition, property } from "../plan/fixtures.js";

describe("audit helpers", () => {
  it("derives snake_case action names from controller and handler", () => {
    expect(deriveAction("IngestionsController", "publish")).toBe("ingestions.publish");
    expect(deriveAction("VisitsController", "addPhoto")).toBe("visits.add_photo");
  });
  it("takes the entity from the first *Id route param", () => {
    expect(entityFromParams({ ingestionId: "abc" })).toEqual({ entityType: "ingestion", entityId: "abc" });
    expect(entityFromParams({ householdId: "HOG-1" })).toEqual({ entityType: "household", entityId: "HOG-1" });
    expect(entityFromParams({})).toEqual({ entityType: null, entityId: null });
  });
  it("validates filters", () => {
    expect(parseAuditFilters({ limit: "10", outcome: "failure", from: "2026-12-01" }).limit).toBe(10);
    expect(() => parseAuditFilters({ limit: "500" })).toThrow();
    expect(() => parseAuditFilters({ outcome: "maybe" })).toThrow();
    expect(() => parseAuditFilters({ from: "not a date" })).toThrow();
  });
  it("neutralizes formulas in CSV cells", () => {
    expect(csvCell("=HYPERLINK(1)")).toBe("'=HYPERLINK(1)");
    expect(csvCell('a,"b"')).toBe('"a,""b"""');
    expect(auditCsv([]).split("\n")[0]).toMatch(/^id,createdAt/);
  });
});

function jpeg(extraSegments: Buffer[] = []) {
  const sos = Buffer.from([0xff, 0xda, 0x00, 0x08, 0x01, 0x01, 0x00, 0x00, 0x3f, 0x00, 0xaa, 0xbb, 0xff, 0xd9]);
  const app0 = Buffer.concat([Buffer.from([0xff, 0xe0, 0x00, 0x07]), Buffer.from("JFIF\0", "latin1")]);
  return Buffer.concat([Buffer.from([0xff, 0xd8]), app0, ...extraSegments, sos]);
}
const segment = (marker: number, payload: string) => {
  const p = Buffer.from(payload, "latin1");
  return Buffer.concat([Buffer.from([0xff, marker, (p.length + 2) >> 8, (p.length + 2) & 0xff]), p]);
};
function pngChunk(type: string, data: Buffer) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  return Buffer.concat([len, Buffer.from(type, "ascii"), data, Buffer.alloc(4)]);
}

describe("photo sanitizer", () => {
  it("detects the type by magic bytes", () => {
    expect(sniffImage(jpeg())).toBe("image/jpeg");
    expect(sniffImage(Buffer.from("GIF89a"))).toBeNull();
  });
  it("removes EXIF/XMP/comments from JPEG and keeps the image data", () => {
    const withExif = jpeg([segment(0xe1, "Exif\0\0GPS 10.96,-74.78"), segment(0xfe, "comment by phone")]);
    const { mime, content } = sanitizeImage(withExif);
    expect(mime).toBe("image/jpeg");
    expect(content.includes(Buffer.from("GPS"))).toBe(false);
    expect(content.includes(Buffer.from("comment"))).toBe(false);
    expect(content.equals(jpeg())).toBe(true);
  });
  it("removes text and EXIF chunks from PNG", () => {
    const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const png = Buffer.concat([sig, pngChunk("IHDR", Buffer.alloc(13)), pngChunk("tEXt", Buffer.from("Author\0Someone")),
      pngChunk("eXIf", Buffer.from("GPS")), pngChunk("IDAT", Buffer.from([1, 2, 3])), pngChunk("IEND", Buffer.alloc(0))]);
    const { content } = sanitizeImage(png);
    expect(content.includes(Buffer.from("Someone"))).toBe(false);
    expect(content.includes(Buffer.from("IDAT"))).toBe(true);
  });
  it("removes EXIF from WebP and clears the VP8X flag", () => {
    const chunk = (type: string, data: Buffer) => {
      const h = Buffer.alloc(8);
      h.write(type, 0, "ascii");
      h.writeUInt32LE(data.length, 4);
      return Buffer.concat([h, data, data.length % 2 ? Buffer.alloc(1) : Buffer.alloc(0)]);
    };
    const vp8x = Buffer.alloc(10);
    vp8x[0] = 0b1000;
    const body = Buffer.concat([chunk("VP8X", vp8x), chunk("VP8 ", Buffer.from([1, 2, 3, 4])), chunk("EXIF", Buffer.from("GPS!"))]);
    const head = Buffer.alloc(12);
    head.write("RIFF", 0, "ascii");
    head.writeUInt32LE(4 + body.length, 4);
    head.write("WEBP", 8, "ascii");
    const { content } = sanitizeImage(Buffer.concat([head, body]));
    expect(content.includes(Buffer.from("GPS!"))).toBe(false);
    expect(content[20] & 0b1000).toBe(0);
    expect(content.readUInt32LE(4)).toBe(content.length - 8);
  });
  it("rejects other files and truncated images", () => {
    expect(() => sanitizeImage(Buffer.from("%PDF-1.7"))).toThrow(InvalidImageError);
    expect(() => sanitizeImage(Buffer.from([0xff, 0xd8, 0xff, 0xe1, 0x10]))).toThrow(InvalidImageError);
    expect(() => sanitizeImage(Buffer.alloc(0))).toThrow(InvalidImageError);
  });
});

describe("visit geolocation and validation", () => {
  it("computes distances and flags far captures beyond accuracy", () => {
    const d = distanceMeters({ lat: 10.9674, lon: -74.7812 }, { lat: 10.9683, lon: -74.7812 });
    expect(d).toBeGreaterThan(95);
    expect(d).toBeLessThan(105);
    expect(isLocationMismatch(140, null)).toBe(false);
    expect(isLocationMismatch(200, null)).toBe(true);
    expect(isLocationMismatch(200, 80)).toBe(false);
    expect(isLocationMismatch(400, 5000)).toBe(true); // accuracy allowance is capped
    expect(isLocationMismatch(null, null)).toBe(false);
  });
  it("requires location and bounds visitedAt", () => {
    const now = new Date("2026-12-09T20:00:00Z");
    expect(() => parseNewVisit({ propertyId: "INM-1" }, now)).toThrow(/ubicación/);
    expect(() => parseNewVisit({ propertyId: "INM-1", lat: 95, lon: 0 }, now)).toThrow();
    expect(() => parseNewVisit({ propertyId: "INM-1", lat: 10, lon: -74, visitedAt: "2026-12-10T20:00:00Z" }, now)).toThrow(/futuro/);
    expect(() => parseNewVisit({ propertyId: "INM-1", lat: 10, lon: -74, visitedAt: "2026-11-01T00:00:00Z" }, now)).toThrow(/7 días/);
    expect(() => parseNewVisit({ propertyId: "INM-1", lat: 10, lon: -74, observedStructuralState: "malo" }, now)).toThrow();
    const ok = parseNewVisit({ propertyId: "INM-1", lat: 10, lon: -74, notes: "  ", visitedAt: "2026-12-09T19:00:00Z" }, now);
    expect(ok.notes).toBeUndefined();
    expect(ok.visitedAt?.toISOString()).toBe("2026-12-09T19:00:00.000Z");
  });
  it("explains why a property needs a visit", () => {
    expect(visitReason({ level: "critical", new_construction_unvisited: true, is_imputed: false })).toBe("Inmueble en nivel crítico");
    expect(visitReason({ level: "low", new_construction_unvisited: true, is_imputed: false })).toBe("Construcción 2026 sin visita técnica");
    expect(visitReason({ level: "high", new_construction_unvisited: false, is_imputed: true })).toBe("Dato imputado en nivel alto");
    expect(visitReason({ level: "high", new_construction_unvisited: false, is_imputed: false })).toBeNull();
  });
});

describe("Ley 1581 consent decision", () => {
  const row = (over: Record<string, unknown> = {}) => ({
    household_id: "H", found: true, accepted: null, policy_version: null, recorded_at: null,
    imported_channel: "sms", imported_accepts: true, ...over,
  });
  const at = new Date("2026-12-09T20:00:00Z");
  it("revocation always wins, even over the imported authorization", () => {
    const d = decide(row({ accepted: false, policy_version: "v1", recorded_at: at }), "H", "sms", "v1", false);
    expect([d.allowed, d.basis]).toEqual([false, "revoked"]);
  });
  it("explicit consent with the current notice is allowed", () => {
    expect(decide(row({ accepted: true, policy_version: "v1", recorded_at: at }), "H", "whatsapp", "v1", true).basis).toBe("explicit");
  });
  it("imported and outdated consents are allowed only outside strict mode", () => {
    expect(decide(row(), "H", "sms", "v1", false)).toMatchObject({ allowed: true, basis: "imported" });
    expect(decide(row(), "H", "sms", "v1", true)).toMatchObject({ allowed: false, basis: "imported" });
    expect(decide(row({ accepted: true, policy_version: "v0", recorded_at: at }), "H", "sms", "v1", true))
      .toMatchObject({ allowed: false, basis: "outdated_policy" });
  });
  it("imported consent only counts on the preferred channel", () => {
    expect(decide(row(), "H", "whatsapp", "v1", false)).toMatchObject({ allowed: false, basis: "no_consent" });
    expect(decide(row({ imported_channel: "visita presencial" }), "H", "sms", "v1", false).basis).toBe("no_consent");
  });
  it("email is never imported: it needs an explicit record", () => {
    expect(decide(row({ imported_channel: "email" }), "H", "email", "v1", false)).toMatchObject({ allowed: false, basis: "no_consent" });
  });
  it("unknown households are never allowed", () => {
    expect(decide(undefined, "H", "sms", "v1", false)).toMatchObject({ allowed: false, basis: "household_not_found" });
  });
  it("validates requests", () => {
    expect(() => parseRecord({ householdId: "H-1", channel: "push", accepted: true, policyVersion: "v1" })).toThrow("celular");
    expect(() => parseRecord({ householdId: "H-1", channel: "fax", accepted: true, policyVersion: "v1" })).toThrow();
    expect(() => parseRecord({ householdId: "H-1", channel: "sms", accepted: "yes", policyVersion: "v1" })).toThrow();
    expect(parseRecord({ householdId: "H-1", channel: "sms", accepted: false, policyVersion: "v1" }).accepted).toBe(false);
    expect(parseCheck({ zoneId: "ZI-01", channel: "sms" })).toEqual({ zoneId: "ZI-01", channel: "sms" });
    expect(() => parseCheck({ items: Array.from({ length: 1001 }, () => ({ householdId: "H", channel: "sms" })) })).toThrow();
  });
});

describe("zone PDF report", () => {
  const e = edition([
    property("P1", "ZA", CRITICAL, { people: 5, watercourseDistanceM: 10 }),
    property("P2", "ZA", HIGH, { people: 3 }),
    property("P3", "ZA", MEDIUM, { people: 2 }),
    property("P4", "ZA", LOW, { people: 1 }),
    property("P5", "ZB", HIGH, { people: 4 }),
  ]);
  e.zoneNames = { ZA: "Arroyo → Centro", ZB: "Ladera" };
  const full = buildPlan(e);
  const model = buildZoneReportModel(buildPlan(e, { zoneIds: ["ZA"] }), full.zones.length, { done: 1, pending: 2 },
    new Date("2026-12-09T21:00:00Z"));

  it("lists the four measures and counts every property of the zone", () => {
    expect(model.measures.map((m) => m.measure)).toEqual(["relocate", "mitigate", "monitor_control", "communicate"]);
    expect(model.totalProperties).toBe(4);
    expect(model.levelsBefore).toEqual({ low: 1, medium: 1, high: 1, critical: 1 });
    expect(model.zoneCount).toBe(2);
    expect(model.measures.reduce((s, m) => s + m.properties, 0)).toBe(model.zone.propertyCount);
  });

  it("renders a PDF with the zone, the distribution and the plan", async () => {
    const pdf = await renderZoneReport(model, { compress: false });
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
    expect(pdf.toString("latin1")).toMatch(/LiberationSans-Bold/); // embedded font: arrows and accents render
    expect(pdf.toString("latin1")).toMatch(/\/URI \(http[^)]*\/public\?zone=ZA\)/); // QR links to the public zone page
    const all = await renderAllZonesReport([model], { compress: false });
    expect(all.length).toBeGreaterThan(pdf.length);
  });

  it("adds the QVAC summary section only when it is given", async () => {
    const plain = await renderZoneReport(model, { compress: false });
    const withAi = await renderZoneReport(model, { compress: false, aiSummary: { text: "Zona prioritaria por crítico.", model: "qwen4-mtp" } });
    expect(withAi.length).toBeGreaterThan(plain.length);
    expect(withAi.subarray(0, 5).toString()).toBe("%PDF-");
  });
});
