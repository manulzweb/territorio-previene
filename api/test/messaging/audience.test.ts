import { describe, expect, it } from "vitest";
import { type HouseholdRow, maskEmail, toCandidate, toRiskLevel } from "../../src/messaging/audience.js";

const row = (over: Partial<HouseholdRow> = {}): HouseholdRow => ({
  householdId: "HOG-1", propertyId: "INM-1", maskedPhone: "314***6696", email: null, riskLevel: "high", hazardLevel: null,
  ...over,
});

describe("audience candidates", () => {
  it("follows the ConsentService decision", () => {
    expect(toCandidate(row(), "sms", true).eligible).toBe(true);
    expect(toCandidate(row(), "sms", false).eligible).toBe(false);
  });

  it("needs a contact even when consent allows it", () => {
    expect(toCandidate(row({ maskedPhone: null }), "sms", true).eligible).toBe(false);
    expect(toCandidate(row(), "email", true).eligible).toBe(false);
  });

  it("push needs a registered device, not a phone number", () => {
    expect(toCandidate(row({ pushDevices: 2 }), "push", true)).toMatchObject({ eligible: true, recipientMasked: "2 celulares" });
    expect(toCandidate(row({ pushDevices: 1 }), "push", false).eligible).toBe(false);
    expect(toCandidate(row({ pushDevices: 0 }), "push", true)).toMatchObject({ eligible: false, recipientMasked: null });
  });

  it("keeps only the masked email of the linked family account", () => {
    expect(toCandidate(row({ email: "ana@example.co" }), "email", true))
      .toMatchObject({ eligible: true, recipientMasked: "a***@example.co" });
    expect(maskEmail("broken")).toBe("***");
  });

  it("maps risk levels with hazard level and medium as fallbacks", () => {
    expect(toRiskLevel("critical", null)).toBe("critical");
    expect(toRiskLevel(null, "Alta")).toBe("high");
    expect(toRiskLevel("critico", null)).toBe("critical");
    expect(toRiskLevel(null, null)).toBe("medium");
  });
});
