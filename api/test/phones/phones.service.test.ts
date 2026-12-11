import { describe, expect, it, vi } from "vitest";
import { MAX_ATTEMPTS, PhonesService, RESEND_WAIT_MS } from "../../src/phones/phones.service.js";
import { TwilioClient } from "../../src/messaging/twilio.js";
import { BrevoSmsClient } from "../../src/messaging/brevo-sms.js";
import { MetaWhatsAppClient } from "../../src/messaging/meta-whatsapp.js";
import { decryptPhone } from "../../src/phones/phone.js";
import { MemoryPhoneStore } from "./memory-phone-store.js";

const config = { accountSid: "ACtest", authToken: "token", messagingServiceSid: "MGtest" };

function setup(opts: { twilio?: "sms" | "verify"; allowed?: string[] } = {}) {
  let now = new Date("2026-12-10T16:00:00Z");
  const clock = () => now;
  const calls: Array<{ url: string; form: URLSearchParams }> = [];
  const fetchMock = vi.fn(async (url: string, init: RequestInit) => {
    calls.push({ url, form: new URLSearchParams(String(init.body)) });
    const body = url.includes("VerificationCheck") ? { status: "approved" } : { sid: "SM123" };
    return new Response(JSON.stringify(body), { status: 200 });
  });
  const twilio = opts.twilio
    ? new TwilioClient({ ...config, verifyServiceSid: opts.twilio === "verify" ? "VAtest" : undefined,
      allowedRecipients: opts.allowed }, fetchMock as unknown as typeof fetch)
    : null;
  const store = new MemoryPhoneStore(clock);
  return { store, calls, fetchMock, service: new PhonesService(store, twilio, clock), advance: (ms: number) => { now = new Date(now.getTime() + ms); } };
}

describe("PhonesService in simulation (no Twilio credentials)", () => {
  it("returns a demo code, verifies it and stores the number encrypted", async () => {
    const { service, store, fetchMock } = setup();
    const sent = await service.requestCode("u1", "300 123 4567");
    expect(sent).toMatchObject({ masked: "+57 *** *** 4567", mode: "simulation" });
    expect(sent.demoCode).toMatch(/^\d{6}$/);
    expect(fetchMock).not.toHaveBeenCalled();

    const status = await service.confirm("u1", sent.demoCode);
    expect(status.phone?.masked).toBe("+57 *** *** 4567");
    expect(JSON.stringify(status)).not.toContain("3001234567");
    expect(store.phone!.ciphertext).not.toContain("3001234567");
    expect(decryptPhone(store.phone!.ciphertext)).toBe("+573001234567");
  });

  it("rejects invalid numbers with a plain message", async () => {
    await expect(setup().service.requestCode("u1", "12345")).rejects.toThrow(/celular colombiano/);
  });

  it("blocks after too many wrong codes and counts the attempts", async () => {
    const { service } = setup();
    const { demoCode } = await service.requestCode("u1", "3001234567");
    const wrong = demoCode === "000000" ? "111111" : "000000";
    for (let i = 1; i < MAX_ATTEMPTS; i++) {
      await expect(service.confirm("u1", wrong)).rejects.toMatchObject({ response: { code: "CODE_INVALID" } });
    }
    await expect(service.confirm("u1", wrong)).rejects.toMatchObject({ response: { code: "CODE_INVALID" } });
    await expect(service.confirm("u1", demoCode)).rejects.toMatchObject({ response: { code: "RATE_LIMITED" } });
  });

  it("expires the code after 10 minutes", async () => {
    const { service, advance } = setup();
    const { demoCode } = await service.requestCode("u1", "3001234567");
    advance(10 * 60_000 + 1);
    await expect(service.confirm("u1", demoCode)).rejects.toMatchObject({ response: { code: "CODE_EXPIRED" } });
  });

  it("rate limits: one request per minute and five per hour", async () => {
    const { service, advance } = setup();
    await service.requestCode("u1", "3001234567");
    await expect(service.requestCode("u1", "3001234567")).rejects.toMatchObject({ status: 429 });
    for (let i = 0; i < 4; i++) { advance(RESEND_WAIT_MS + 1); await service.requestCode("u1", "3001234567"); }
    advance(RESEND_WAIT_MS + 1);
    await expect(service.requestCode("u1", "3001234567")).rejects.toMatchObject({ status: 429 });
  });

  it("requires a linked household and lets the family remove the number", async () => {
    const { service, store } = setup();
    store.household = null;
    await expect(service.status("u1")).rejects.toMatchObject({ status: 403 });
    store.household = { ingestionId: "e", householdId: "H1" };
    const { demoCode } = await service.requestCode("u1", "3001234567");
    await service.confirm("u1", demoCode);
    expect((await service.remove("u1")).phone).toBeNull();
  });
});

describe("PhonesService with Twilio", () => {
  it("sends the own code by SMS through Twilio and never returns it", async () => {
    const { service, calls } = setup({ twilio: "sms" });
    const sent = await service.requestCode("u1", "300 123 4567");
    expect(sent.mode).toBe("live");
    expect(sent).not.toHaveProperty("demoCode");
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toContain("/Accounts/ACtest/Messages.json");
    expect(calls[0].form.get("To")).toBe("+573001234567");
    expect(calls[0].form.get("MessagingServiceSid")).toBe("MGtest");
    const code = calls[0].form.get("Body")!.match(/\b(\d{6})\b/)![1];
    expect((await service.confirm("u1", code)).phone).not.toBeNull();
  });

  it("says plainly that WhatsApp is not available when no WhatsApp sender is configured", async () => {
    const { service, calls } = setup({ twilio: "sms" });
    await expect(service.requestCode("u1", "3001234567", "whatsapp")).rejects.toMatchObject({
      response: { code: "CODE_NOT_SENT", message: expect.stringMatching(/WhatsApp todavía no está disponible/) } });
    expect(calls).toHaveLength(0);
    expect((await service.status("u1")).channels).toEqual(["sms"]);
  });

  it("uses Twilio Verify when a verify service is configured", async () => {
    const { service, calls } = setup({ twilio: "verify" });
    await service.requestCode("u1", "3001234567");
    expect(calls[0].url).toContain("/Services/VAtest/Verifications");
    expect(calls[0].form.get("Channel")).toBe("sms");
    expect((await service.confirm("u1", "123456")).phone).not.toBeNull();
    expect(calls[1].url).toContain("/VerificationCheck");
  });

  it("honors the optional staging allowlist without blocking production use", async () => {
    const { service, calls } = setup({ twilio: "sms", allowed: ["+573009999999"] });
    await expect(service.requestCode("u1", "3001234567")).rejects.toThrow(/lista de destinatarios permitidos/);
    expect(calls).toHaveLength(0);
    await service.requestCode("u1", "3009999999");
    expect(calls).toHaveLength(1);
  });
});

describe("PhonesService with Brevo SMS and Meta WhatsApp", () => {
  const clock = () => new Date("2026-12-10T16:00:00Z");
  const metaConfig = { accessToken: "tok", phoneNumberId: "123", apiVersion: "v21.0", templateLanguage: "es" };

  function providers(opts: { brevoStatus?: number; otpTemplate?: string } = {}) {
    const requests: Array<{ url: string; body: Record<string, unknown> }> = [];
    const fetchMock = vi.fn(async (url: string, init: RequestInit) => {
      requests.push({ url, body: JSON.parse(String(init.body)) });
      if (url.includes("brevo")) {
        return opts.brevoStatus ? new Response("{}", { status: opts.brevoStatus }) : new Response(JSON.stringify({ messageId: 1 }), { status: 201 });
      }
      return new Response(JSON.stringify({ messages: [{ id: "wamid.1" }] }), { status: 200 });
    }) as unknown as typeof fetch;
    const brevo = new BrevoSmsClient({ apiKey: "k", sender: "PrevIA" }, fetchMock);
    const meta = new MetaWhatsAppClient({ ...metaConfig, otpTemplateName: opts.otpTemplate }, fetchMock);
    const service = new PhonesService(new MemoryPhoneStore(clock), null, clock, brevo, meta);
    return { service, requests };
  }

  it("sends the WhatsApp code with the approved authentication template and lets the family confirm it", async () => {
    const { service, requests } = providers({ otpTemplate: "previa_codigo" });
    expect((await service.status("u1")).channels).toEqual(["sms", "whatsapp"]);
    const sent = await service.requestCode("u1", "3001234567", "whatsapp");
    expect(sent).not.toHaveProperty("demoCode");
    expect(requests).toHaveLength(1);
    expect(requests[0].url).toBe("https://graph.facebook.com/v21.0/123/messages");
    const template = requests[0].body.template as { name: string; components: Array<{ type: string; parameters: Array<{ text: string }> }> };
    expect(template.name).toBe("previa_codigo");
    const code = template.components[0].parameters[0].text;
    expect(code).toMatch(/^\d{6}$/);
    expect(template.components[1]).toMatchObject({ type: "button", sub_type: "url", index: "0" });
    expect((await service.confirm("u1", code)).phone).not.toBeNull();
  });

  it("only offers SMS while the WhatsApp authentication template is missing", async () => {
    const { service, requests } = providers();
    expect((await service.status("u1")).channels).toEqual(["sms"]);
    await expect(service.requestCode("u1", "3001234567", "whatsapp")).rejects.toThrow(/WhatsApp todavía no está disponible/);
    expect(requests).toHaveLength(0);
  });

  it("explains Brevo account problems instead of a generic message", async () => {
    const { service } = providers({ brevoStatus: 402 });
    await expect(service.requestCode("u1", "3001234567")).rejects.toMatchObject({
      response: { code: "CODE_NOT_SENT", message: expect.stringMatching(/créditos de SMS/) } });
  });

  it("keeps the generic retry message for temporary Brevo failures", async () => {
    const { service } = providers({ brevoStatus: 503 });
    await expect(service.requestCode("u1", "3001234567")).rejects.toMatchObject({ status: 503 });
  });
});
