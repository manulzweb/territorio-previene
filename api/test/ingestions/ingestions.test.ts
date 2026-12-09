import { describe, expect, it } from "vitest";
import { IngestionsService } from "../../src/ingestions/ingestions.service.js";
import { severeIssues, type QualityReport } from "../../src/ingestions/quality-report.js";
import { hazardLevel, hazardType, translateZoneFeature } from "../../src/ingestions/source-mapping.js";
import type { PipelineRunner } from "../../src/ingestions/pipeline.runner.js";
import type { RiskService } from "../../src/risk/risk.service.js";

const report = (over: Partial<Record<number, object>> = {}): QualityReport => ({
  summary: {
    propertiesReceived: 915, propertiesValid: 910, households: 1220, people: 4560, zones: 14, duplicates: 5,
    coordinatesCorrected: 3, neighborhoodsNormalized: 6, blanksHandled: 37, newConstructions2026: 41, newConstructions2026Unvisited: 30,
  },
  steps: [1, 2, 3, 4, 5, 6, 7].map((step) => ({ step, name: "", rule: "", affected: 0, rowsAfter: 910, ...(over[step] ?? {}) })),
});

describe("source mapping (NAMING.md §8)", () => {
  it("translates hazard enums and keeps unknown values", () => {
    expect(hazardType("inundacion")).toBe("flood");
    expect(hazardType("incendio_forestal")).toBe("wildfire");
    expect(hazardLevel("Alta")).toBe("high");
    expect(hazardType("")).toBeNull();
    expect(hazardType("otro")).toBe("otro");
  });

  it("translates zone feature properties to English keys", () => {
    const f = translateZoneFeature({
      type: "Feature", geometry: { type: "Polygon" },
      properties: { id_zona: "ZI-01", nombre_zona: "San Isidro", tipo_amenaza: "inundacion", nivel_amenaza: "media",
        elemento: "cauce", barrios: "A, B", umbral_lluvia_mm_h: 25 },
    });
    expect(f.properties).toEqual({ zoneId: "ZI-01", zoneName: "San Isidro", hazardType: "flood", hazardLevel: "medium",
      element: "watercourse", neighborhoods: ["A", "B"], rainThresholdMmH: 25 });
  });
});

describe("severeIssues (D-031)", () => {
  it("sample report has no severe issues (37/910 imputed < 10 %)", () => {
    expect(severeIssues(report({ 5: { propertiesWithImputedData: 37 } }))).toEqual([]);
  });
  it("flags imputation over 10 %, unknown zones, inconsistent people and unresolved coordinates", () => {
    const issues = severeIssues(report({
      3: { unresolved: ["INM-1"] }, 5: { propertiesWithImputedData: 100 },
      7: { propertiesWithoutValidZone: ["INM-2"], propertiesWithInconsistentPeople: ["INM-3", "INM-4"] },
    }));
    expect(issues).toHaveLength(4);
  });
  it("tolerates a missing report", () => expect(severeIssues(null)).toEqual([]));
});

/** Minimal pg Pool double: an in-memory `ingestion` row and an audit log. */
function fakePool(status: string) {
  const row = { id: "00000000-0000-4000-8000-000000000001", status, created_by: "a", created_at: new Date(0), published_at: null as Date | null,
    rejection_reason: null, justification: null, error: null, report: report() };
  const audit: string[] = [];
  const query = async (sql: string, params: unknown[] = []) => {
    if (sql.startsWith("SELECT id, status")) return { rows: [row] };
    if (sql.startsWith("INSERT INTO audit_log")) { audit.push(String(params[1])); return { rows: [] }; }
    if (sql.includes("SET status='published'")) { row.status = "published"; row.published_at = new Date(1); return { rows: [] }; }
    return { rows: [] };
  };
  const pool = { query, connect: async () => ({ query, release: () => undefined }) };
  return { pool, row, audit };
}

describe("publish hook -> RiskService.computeIngestion", () => {
  const runner = {} as PipelineRunner;

  it("computes risk after publishing", async () => {
    const { pool, audit } = fakePool("in_review");
    const calls: string[] = [];
    const risk = { computeIngestion: async (id: string) => { calls.push(id); return { ingestionId: id, propertyCount: 910 }; } } as unknown as RiskService;
    const svc = new IngestionsService(pool as never, runner, risk);
    const out = await svc.publish("00000000-0000-4000-8000-000000000001", "a", true);
    expect(out.status).toBe("published");
    expect(out.risk?.status).toBe("computed");
    expect(calls).toEqual(["00000000-0000-4000-8000-000000000001"]);
    expect(audit).toEqual(["ingestion.published", "risk.computed"]);
  });

  it("keeps the edition published and audits when risk fails", async () => {
    const { pool, audit } = fakePool("in_review");
    const risk = { computeIngestion: async () => { throw new Error("boom"); } } as unknown as RiskService;
    const out = await new IngestionsService(pool as never, runner, risk).publish("00000000-0000-4000-8000-000000000001", "a", true);
    expect(out.status).toBe("published");
    expect(out.risk).toMatchObject({ status: "failed", code: "RISK_UNAVAILABLE" });
    expect(audit).toEqual(["ingestion.published", "risk.failed"]);
  });

  it("rejects publishing without confirm", async () => {
    const { pool } = fakePool("in_review");
    await expect(new IngestionsService(pool as never, runner).publish("x", "a", false)).rejects.toMatchObject({ status: 400 });
  });
});
