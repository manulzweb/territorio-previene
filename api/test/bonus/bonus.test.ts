import { describe, expect, it, vi } from "vitest";
import { summarizeRain } from "../../src/alerts/rain.js";
import { createInvitationToken, hashInvitation } from "../../src/family/invitation.js";
import { SimulationProvider, TwilioProvider } from "../../src/notifications/notification-provider.js";

describe("Alertas por zone", () => {
  it("distingue el peak de la última superación y excluye valores iguales al umbral", () => {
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

describe("Proveedores de notificación", () => {
  it("devuelve el conteo simulated", async () => {
    const proveedor = new SimulationProvider();
    expect(proveedor.simulated).toBe(true);
    expect(await proveedor.send("sms", "PRUEBA", 2)).toEqual({ accepted: 2, failed: 0 });
  });

  it("Twilio usa exclusivamente el listado de pruebas de su channel y deduplica destinos", async () => {
    const http = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 201 }));
    const proveedor = new TwilioProvider({
      TWILIO_ACCOUNT_SID: `AC${"0".repeat(32)}`, TWILIO_AUTH_TOKEN: "mock",
      TWILIO_FROM_WHATSAPP: "+12025550100", TWILIO_TEST_NUMBERS_WHATSAPP: "+12025550101,+12025550101",
      TWILIO_TEST_NUMBERS_SMS: "+12025550102",
    }, http);
    expect(await proveedor.send("whatsapp", "PRUEBA", 5)).toEqual({ accepted: 1, failed: 0 });
    expect(http).toHaveBeenCalledTimes(1);
    expect((http.mock.calls[0][1]?.body as URLSearchParams).get("To")).toBe("whatsapp:+12025550101");
    await expect(proveedor.send("sms", "PRUEBA", 5)).rejects.toThrow("incompleta");
    expect(http).toHaveBeenCalledTimes(1);
  });
});

describe("Invitación", () => {
  it("genera UUID v7 únicos, normaliza el hash y descarta otras versiones", () => {
    const token = createInvitationToken();
    expect(token).not.toBe(createInvitationToken());
    expect(hashInvitation(token)).toMatch(/^[0-9a-f]{64}$/);
    expect(hashInvitation(token)).toBe(hashInvitation(token.toUpperCase()));
    expect(hashInvitation("e9f8bbc8-0f17-470a-b863-e9dc4fac444b")).toBeNull();
  });
});
