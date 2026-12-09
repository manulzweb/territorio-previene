import { describe, expect, it, vi } from "vitest";
import { summarizeRain } from "../../src/alerts/rain.js";
import { createInvitationToken, hashInvitation } from "../../src/family/invitation.js";
import { SimulationProvider, TwilioProvider } from "../../src/notifications/notification-provider.js";

describe("Rain alerts per zone", () => {
  it("tells the peak from the last exceedance and excludes values equal to the threshold", () => {
    const alerts = summarizeRain(
      [{ zoneId: "Z", zoneName: "Zona", thresholdMmH: 20 }],
      [{ stationId: "P", coveredZoneIds: "Y, Z" }],
      [
        { stationId: "P", measuredAt: "2026-09-01 01:00", rainMm: 50 },
        { stationId: "P", measuredAt: "2026-09-01 02:00", rainMm: 30 },
        { stationId: "P", measuredAt: "2026-09-02 02:00", rainMm: 20 },
        { stationId: "Q", measuredAt: "2026-09-01 04:00", rainMm: 99 },
      ],
    );
    expect(alerts).toHaveLength(1);
    expect(alerts[0]).toMatchObject({ peakMmH: 50, peakAt: "2026-09-01 02:00", exceedances: 2, active: true });
  });
});

describe("Notification providers", () => {
  it("returns the simulated count", async () => {
    const provider = new SimulationProvider();
    expect(provider.simulated).toBe(true);
    expect(await provider.send("sms", "PRUEBA", 2)).toEqual({ accepted: 2, failed: 0 });
  });

  it("Twilio only uses the test numbers of its channel and deduplicates recipients", async () => {
    const http = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 201 }));
    const provider = new TwilioProvider({
      TWILIO_ACCOUNT_SID: `AC${"0".repeat(32)}`, TWILIO_AUTH_TOKEN: "mock",
      TWILIO_FROM_WHATSAPP: "+12025550100", TWILIO_TEST_NUMBERS_WHATSAPP: "+12025550101,+12025550101",
      TWILIO_TEST_NUMBERS_SMS: "+12025550102",
    }, http);
    expect(await provider.send("whatsapp", "PRUEBA", 5)).toEqual({ accepted: 1, failed: 0 });
    expect(http).toHaveBeenCalledTimes(1);
    expect((http.mock.calls[0][1]?.body as URLSearchParams).get("To")).toBe("whatsapp:+12025550101");
    await expect(provider.send("sms", "PRUEBA", 5)).rejects.toThrow("incompleta");
    expect(http).toHaveBeenCalledTimes(1);
  });
});

describe("Invitation", () => {
  it("creates unique UUID v7 tokens, normalizes the hash and rejects other versions", () => {
    const token = createInvitationToken();
    expect(token).not.toBe(createInvitationToken());
    expect(hashInvitation(token)).toMatch(/^[0-9a-f]{64}$/);
    expect(hashInvitation(token)).toBe(hashInvitation(token.toUpperCase()));
    expect(hashInvitation("e9f8bbc8-0f17-470a-b863-e9dc4fac444b")).toBeNull();
  });
});
