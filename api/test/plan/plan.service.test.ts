import { describe, expect, it } from "vitest";
import { PlanService } from "../../src/plan/plan.service.js";
import { RiskProfileMismatchError, RiskUnavailableError, type RiskPort } from "../../src/plan/risk.port.js";
import type { RiskEdition } from "../../src/plan/types.js";
import { CRITICAL, HIGH, edition, property } from "./fixtures.js";

const ed = edition([property("A", "ZA", CRITICAL), property("B", "ZB", HIGH)]);
const service = (port: RiskPort) => new PlanService(port);
const withEdition = (e: RiskEdition | null): RiskPort => ({ publishedEdition: async () => e });
const body = (err: unknown) => (err as { getResponse: () => unknown }).getResponse();

describe("PlanService", () => {
  it("returns 409 NO_PUBLISHED_EDITION when nothing is published", async () => {
    const err = await service(withEdition(null)).plan().catch((e: unknown) => e);
    expect(err).toMatchObject({ status: 409 });
    expect(body(err)).toMatchObject({ code: "NO_PUBLISHED_EDITION" });
  });
  it("returns 503 RISK_UNAVAILABLE when the Risk Engine has no results yet", async () => {
    const port: RiskPort = { publishedEdition: async () => { throw new RiskUnavailableError("no risk"); } };
    const err = await service(port).plan().catch((e: unknown) => e);
    expect(err).toMatchObject({ status: 503 });
    expect(body(err)).toMatchObject({ code: "RISK_UNAVAILABLE" });
  });
  it("returns 409 INCONSISTENT_RISK_PROFILE when the stored calibration has another revision", async () => {
    const port: RiskPort = { publishedEdition: async () => { throw new RiskProfileMismatchError("other revision"); } };
    const err = await service(port).plan().catch((e: unknown) => e);
    expect(err).toMatchObject({ status: 409 });
    expect(body(err)).toMatchObject({ code: "INCONSISTENT_RISK_PROFILE" });
  });
  it("returns 409 INCONSISTENT_RISK_PROFILE when the profile does not reproduce stored scores", async () => {
    const bad = edition([{ ...property("A", "ZA", CRITICAL), score: 10 }]);
    const err = await service(withEdition(bad)).plan().catch((e: unknown) => e);
    expect(body(err)).toMatchObject({ code: "INCONSISTENT_RISK_PROFILE" });
  });
  it("rejects unknown zones and factors outside [0,1] with VALIDATION_ERROR", async () => {
    const s = service(withEdition(ed));
    for (const req of [
      { zoneIds: ["ZZ"] }, { factors: { hazard: 1.5 } }, { factors: { physicalVulnerability: "0.5" } }, { workQuantities: { ZA: { linearMeters: -1 } } },
    ]) {
      const err = await s.simulate(req).catch((e: unknown) => e);
      expect(err).toMatchObject({ status: 400 });
      expect(body(err)).toMatchObject({ code: "VALIDATION_ERROR" });
    }
  });
  it("simulates with editable factors and zones without touching the edition", async () => {
    const r = await service(withEdition(ed)).simulate({ zoneIds: ["ZA"], factors: { hazard: 0.5, physicalVulnerability: 0.4 } });
    expect(r.label).toBe("hypothetical_simulation");
    expect(r.zones.map((z) => z.zoneId)).toEqual(["ZA"]);
    expect("details" in r.zones[0]).toBe(false);
    expect(r.assumptions.factors).toEqual({ hazard: 0.5, physicalVulnerability: 0.4 });
    expect(ed.properties[0].score).toBeCloseTo(68.4, 10);
  });
  it("unknown zone returns 404 NOT_FOUND", async () => {
    const err = await service(withEdition(ed)).zone("ZZ").catch((e: unknown) => e);
    expect(err).toMatchObject({ status: 404 });
    expect(body(err)).toMatchObject({ code: "NOT_FOUND" });
  });
});
