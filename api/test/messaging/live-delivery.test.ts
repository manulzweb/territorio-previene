import { describe, expect, it, vi } from "vitest";
import { UnauthorizedException } from "@nestjs/common";
import type { HouseholdRow } from "../../src/messaging/audience.js";
import { InMemoryMessageQueue } from "../../src/messaging/memory.queue.js";
import { MessagesService } from "../../src/messaging/messages.service.js";
import { LiveProvider, providerFromEnv, SimulatedProvider } from "../../src/messaging/providers.js";
import { ResendEmailSender } from "../../src/messaging/email-resend.js";
import { TwilioClient, twilioSignature, validateTwilioSignature } from "../../src/messaging/twilio.js";
import { TwilioWebhookController } from "../../src/messaging/twilio-webhook.controller.js";
import { MemoryMessageStore } from "./memory-store.js";

describe("Twilio request signature", () => {
  // Example from Twilio's webhook security documentation.
  const url = "https://mycompany.com/myapp.php?foo=1&bar=2";
  const params = { CallSid: "CA1234567890ABCDE", Caller: "+12349013030", Digits: "1234", From: "+12349013030", To: "+18005551212" };
  const signature = "0/KCTR6DLpKmkAf8muzZqo1nDgQ=";

  it("matches the documented example and rejects tampering", () => {
    expect(twilioSignature("12345", url, params)).toBe(signature);
    expect(validateTwilioSignature("12345", url, params, signature)).toBe(true);
    expect(validateTwilioSignature("12345", url, { ...params, Digits: "9999" }, signature)).toBe(false);
    expect(validateTwilioSignature("other-token", url, params, signature)).toBe(false);
    expect(validateTwilioSignature("12345", url, params, undefined)).toBe(false);
  });
});

function twilioMock(status = 201, body: unknown = { sid: "SMabc" }) {
  const calls: Array<{ url: string; form: URLSearchParams; auth: string }> = [];
  const fetchMock = vi.fn(async (url: string, init: RequestInit) => {
    calls.push({ url, form: new URLSearchParams(String(init.body)), auth: String((init.headers as Record<string, string>).Authorization) });
    return new Response(JSON.stringify(body), { status });
  }) as unknown as typeof fetch;
  return { calls, fetchMock };
}
const base = { accountSid: "ACx", authToken: "tok", messagingServiceSid: "MGx", whatsappFrom: "+14155238886",
  statusCallbackUrl: "https://api.example.co/api/webhooks/twilio/status" };

describe("TwilioClient", () => {
  it("sends SMS and WhatsApp with the status callback, to any number when there is no allowlist", async () => {
    const { calls, fetchMock } = twilioMock();
    const client = new TwilioClient(base, fetchMock);
    expect(await client.sendMessage({ channel: "sms", to: "+573001234567", body: "Hola" })).toBe("SMabc");
    await client.sendMessage({ channel: "whatsapp", to: "+573001234567", body: "Hola" });
    expect(calls[0].form.get("To")).toBe("+573001234567");
    expect(calls[0].form.get("MessagingServiceSid")).toBe("MGx");
    expect(calls[0].form.get("StatusCallback")).toBe(base.statusCallbackUrl);
    expect(calls[0].auth).toBe(`Basic ${Buffer.from("ACx:tok").toString("base64")}`);
    expect(calls[1].form.get("To")).toBe("whatsapp:+573001234567");
    expect(calls[1].form.get("From")).toBe("whatsapp:+14155238886");
    expect(calls[1].form.get("Body")).toBe("Hola");
  });

  it("uses the approved WhatsApp template when configured", async () => {
    const { calls, fetchMock } = twilioMock();
    const client = new TwilioClient({ ...base, whatsappContentSid: "HXabc" }, fetchMock);
    await client.sendMessage({ channel: "whatsapp", to: "+573001234567", body: "x", whatsappTemplate: { "1": "Loma", "2": "Alto", "3": "https://x.co" } });
    expect(calls[0].form.get("ContentSid")).toBe("HXabc");
    expect(JSON.parse(calls[0].form.get("ContentVariables")!)).toEqual({ "1": "Loma", "2": "Alto", "3": "https://x.co" });
    expect(calls[0].form.has("Body")).toBe(false);
  });

  it("only keeps the Twilio error code and classifies retries", async () => {
    const bad = new TwilioClient(base, twilioMock(400, { code: 21211, message: "invalid +573001234567" }).fetchMock);
    await expect(bad.sendMessage({ channel: "sms", to: "+573001234567", body: "x" }))
      .rejects.toMatchObject({ code: "twilio_21211", retryable: false, message: "twilio_21211" });
    const down = new TwilioClient(base, twilioMock(503, {}).fetchMock);
    await expect(down.sendMessage({ channel: "sms", to: "+573001234567", body: "x" })).rejects.toMatchObject({ retryable: true });
  });

  it("allowlist is optional and blocks other numbers when set", async () => {
    const { fetchMock } = twilioMock();
    const client = new TwilioClient({ ...base, allowedRecipients: ["+573009999999"] }, fetchMock);
    await expect(client.sendMessage({ channel: "sms", to: "+573001234567", body: "x" })).rejects.toMatchObject({ code: "recipient_not_allowed" });
    await expect(client.sendMessage({ channel: "sms", to: "+573009999999", body: "x" })).resolves.toBe("SMabc");
  });
});

describe("providerFromEnv", () => {
  it("is simulated outside production or without credentials", () => {
    expect(providerFromEnv({ APP_MODE: "simulation", TWILIO_ACCOUNT_SID: "AC", TWILIO_AUTH_TOKEN: "t" }).simulated).toBe(true);
    expect(providerFromEnv({ APP_MODE: "production" }).simulated).toBe(true);
  });
  it("goes live per channel when production credentials exist", () => {
    const p = providerFromEnv({ APP_MODE: "production", TWILIO_ACCOUNT_SID: "AC", TWILIO_AUTH_TOKEN: "t",
      TWILIO_MESSAGING_SERVICE_SID: "MG", RESEND_API_KEY: "re_x", EMAIL_FROM: "PrevIA <avisos@x.co>" });
    expect(p.simulated).toBe(false);
    expect([p.simulatedFor("sms"), p.simulatedFor("whatsapp"), p.simulatedFor("email")]).toEqual([false, true, false]);
  });
});

describe("live dispatch", () => {
  const household = (id: string, over: Partial<HouseholdRow> = {}): HouseholdRow => ({
    householdId: id, propertyId: `INM-${id}`, maskedPhone: "314***0000", verifiedPhoneMasked: null, email: null, riskLevel: "high",
    hazardLevel: null, ...over });

  function setup() {
    const { calls, fetchMock } = twilioMock();
    const emails: Array<Record<string, unknown>> = [];
    const emailFetch = vi.fn(async (_url: string, init: RequestInit) => {
      emails.push(JSON.parse(String(init.body)));
      return new Response(JSON.stringify({ id: "em_1" }), { status: 200 });
    }) as unknown as typeof fetch;
    const provider = new LiveProvider(new TwilioClient(base, fetchMock),
      new ResendEmailSender({ apiKey: "re_x", from: "PrevIA <avisos@x.co>" }, emailFetch), new SimulatedProvider());
    const store = new MemoryMessageStore([
      household("H1", { verifiedPhoneMasked: "+57 *** *** 4567", email: "ana@example.co" }),
      household("H2"), // census phone only: masked, cannot be reached for real
    ]);
    for (const h of ["H1", "H2"]) for (const c of ["sms", "whatsapp", "email"]) store.allowed.add(`${h}:${c}`);
    store.recipients.set("H1:sms", "+573001234567").set("H1:whatsapp", "+573001234567").set("H1:email", "ana@example.co");
    const queue = new InMemoryMessageQueue({ attempts: 1, backoffMs: 5, ratePerMinute: 1000, concurrency: 1 });
    const service = new MessagesService(store, queue, provider);
    return { service, store, queue, calls, emails };
  }

  it("sends real SMS, WhatsApp and email only to verified contacts", async () => {
    const { service, store, queue, calls, emails } = setup();
    const dispatch = await service.dispatch({ zoneId: "ZD-01", channels: ["sms", "whatsapp", "email"] }, "admin");
    expect(dispatch).toMatchObject({ messagesQueued: 3, skippedWithoutConsent: 3, simulated: false });
    service.onModuleInit();
    await queue.drain();
    expect(calls.map((c) => c.form.get("To")).sort()).toEqual(["+573001234567", "whatsapp:+573001234567"]);
    expect(emails).toHaveLength(1);
    expect(emails[0]).toMatchObject({ to: ["ana@example.co"], from: "PrevIA <avisos@x.co>" });
    expect(String(emails[0].html)).not.toContain("PRUEBA");
    const messages = [...store.messages.values()];
    expect(messages.every((m) => m.status === "sent" && !m.simulated)).toBe(true);
    // Only masked recipients are persisted.
    expect(JSON.stringify(messages)).not.toContain("3001234567");
    expect((await service.dashboard()).channelModes).toEqual({ sms: "live", whatsapp: "live", email: "live" });
  });

  it("fails without retry when the verified contact disappears before sending", async () => {
    const { service, store, queue } = setup();
    await service.dispatch({ zoneId: "ZD-01", channels: ["sms"] }, "admin");
    store.recipients.clear();
    service.onModuleInit();
    await queue.drain();
    expect([...store.messages.values()][0]).toMatchObject({ status: "failed", lastError: "no_verified_recipient", attempts: 1 });
  });

  it("applies delivery status callbacks through the signed webhook", async () => {
    const { service, store, queue } = setup();
    await service.dispatch({ zoneId: "ZD-01", channels: ["sms"] }, "admin");
    service.onModuleInit();
    await queue.drain();
    const [message] = [...store.messages.values()];
    expect(message.providerMessageId).toBe("SMabc");

    const env = { TWILIO_ACCOUNT_SID: "ACx", TWILIO_AUTH_TOKEN: "tok", TWILIO_WEBHOOK_BASE_URL: "https://api.example.co" };
    Object.assign(process.env, env);
    try {
      const controller = new TwilioWebhookController(service);
      const body = { MessageSid: "SMabc", MessageStatus: "undelivered", ErrorCode: "30003", To: "+573001234567" };
      const signature = twilioSignature("tok", base.statusCallbackUrl, body);
      await controller.status(body, signature);
      expect(store.deliveries).toEqual([{ providerMessageId: "SMabc", status: "undelivered", errorCode: "30003" }]);
      expect(message).toMatchObject({ status: "failed", lastError: "twilio_30003" });
      await expect(controller.status(body, "forged")).rejects.toBeInstanceOf(UnauthorizedException);
      await expect(controller.status(body, undefined)).rejects.toBeInstanceOf(UnauthorizedException);
    } finally {
      for (const key of Object.keys(env)) delete process.env[key];
    }
  });
});
