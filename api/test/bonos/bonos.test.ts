import { describe, expect, it, vi } from "vitest";
import { resumirLluvia } from "../../src/alertas/lluvia.js";
import { crearTokenFamilia, hashInvitacion } from "../../src/familia/invitacion.js";
import { SimulationProvider, TwilioProvider } from "../../src/notificaciones/notification-provider.js";

describe("Alertas por zona", () => {
  it("distingue el pico de la última superación y excluye valores iguales al umbral", () => {
    const alertas = resumirLluvia(
      [{ id_zona: "Z", nombre_zona: "Zona", umbral_mm_h: 20 }],
      [{ id_estacion: "P", zonas_cubiertas: "Y, Z" }],
      [
        { id_estacion: "P", fecha_hora: "2026-09-01 01:00", lluvia_mm: 50 },
        { id_estacion: "P", fecha_hora: "2026-09-01 02:00", lluvia_mm: 30 },
        { id_estacion: "P", fecha_hora: "2026-09-02 02:00", lluvia_mm: 20 },
        { id_estacion: "Q", fecha_hora: "2026-09-01 04:00", lluvia_mm: 99 },
      ],
    );
    expect(alertas).toHaveLength(1);
    expect(alertas[0]).toMatchObject({ pico_mm_h: 50, fechaPico: "2026-09-01 02:00", superaciones: 2, activa: true });
  });
});

describe("Proveedores de notificación", () => {
  it("devuelve el conteo simulado", async () => {
    const proveedor = new SimulationProvider();
    expect(proveedor.simulado).toBe(true);
    expect(await proveedor.enviar("sms", "PRUEBA", 2)).toEqual({ aceptados: 2, fallidos: 0 });
  });

  it("Twilio usa exclusivamente el listado de pruebas de su canal y deduplica destinos", async () => {
    const http = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 201 }));
    const proveedor = new TwilioProvider({
      TWILIO_ACCOUNT_SID: `AC${"0".repeat(32)}`, TWILIO_AUTH_TOKEN: "mock",
      TWILIO_FROM_WHATSAPP: "+12025550100", TWILIO_TEST_NUMBERS_WHATSAPP: "+12025550101,+12025550101",
      TWILIO_TEST_NUMBERS_SMS: "+12025550102",
    }, http);
    expect(await proveedor.enviar("whatsapp", "PRUEBA", 5)).toEqual({ aceptados: 1, fallidos: 0 });
    expect(http).toHaveBeenCalledTimes(1);
    expect((http.mock.calls[0][1]?.body as URLSearchParams).get("To")).toBe("whatsapp:+12025550101");
    await expect(proveedor.enviar("sms", "PRUEBA", 5)).rejects.toThrow("incompleta");
    expect(http).toHaveBeenCalledTimes(1);
  });
});

describe("Invitación", () => {
  it("genera UUID v7 únicos, normaliza el hash y descarta otras versiones", () => {
    const token = crearTokenFamilia();
    expect(token).not.toBe(crearTokenFamilia());
    expect(hashInvitacion(token)).toMatch(/^[0-9a-f]{64}$/);
    expect(hashInvitacion(token)).toBe(hashInvitacion(token.toUpperCase()));
    expect(hashInvitacion("e9f8bbc8-0f17-470a-b863-e9dc4fac444b")).toBeNull();
  });
});
