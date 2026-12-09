import { describe, expect, it } from "vitest";
import { evaluateConsent, type HouseholdRow, maskEmail, toRiskLevel } from "../../src/messaging/audience.js";

const row = (over: Partial<HouseholdRow> = {}): HouseholdRow => ({
  householdId: "HOG-1", propertyId: "INM-1", acceptsNotifications: true, preferredChannel: "SMS",
  maskedPhone: "314***6696", email: null, consents: {}, hasConsentHistory: false, riskLevel: "high", hazardLevel: null,
  ...over,
});

describe("Ley 1581 consent", () => {
  it("uses the preferred channel as initial authorization when there is no consent history", () => {
    expect(evaluateConsent(row(), "sms").eligible).toBe(true);
    expect(evaluateConsent(row(), "whatsapp").eligible).toBe(false);
  });

  it("an explicit withdrawal wins over the preferred channel", () => {
    expect(evaluateConsent(row({ consents: { sms: false }, hasConsentHistory: true }), "sms").eligible).toBe(false);
    expect(evaluateConsent(row({ hasConsentHistory: true }), "sms").eligible).toBe(false);
    expect(evaluateConsent(row({ consents: { whatsapp: true }, hasConsentHistory: true }), "whatsapp").eligible).toBe(true);
  });

  it("never sends without accepts_notifications or without a phone", () => {
    expect(evaluateConsent(row({ acceptsNotifications: false, consents: { sms: true } }), "sms").eligible).toBe(false);
    expect(evaluateConsent(row({ acceptsNotifications: null }), "sms").eligible).toBe(false);
    expect(evaluateConsent(row({ maskedPhone: null }), "sms").eligible).toBe(false);
  });

  it("email needs an explicit yes and a linked account email; only the masked address is kept", () => {
    expect(evaluateConsent(row({ email: "ana@example.co" }), "email").eligible).toBe(false);
    const ok = evaluateConsent(row({ email: "ana@example.co", consents: { email: true }, hasConsentHistory: true }), "email");
    expect(ok).toMatchObject({ eligible: true, recipientMasked: "a***@example.co" });
    expect(maskEmail("broken")).toBe("***");
  });

  it("maps risk levels with hazard level and medium as fallbacks", () => {
    expect(toRiskLevel("critical", null)).toBe("critical");
    expect(toRiskLevel(null, "Alta")).toBe("high");
    expect(toRiskLevel("critico", null)).toBe("critical");
    expect(toRiskLevel(null, null)).toBe("medium");
  });
});
