import { describe, expect, it, vi } from "vitest";
import { UnauthorizedException } from "@nestjs/common";
import type { HouseholdRow } from "../../src/messaging/audience.js";
import { InMemoryMessageQueue } from "../../src/messaging/memory.queue.js";
import { MessagesService } from "../../src/messaging/messages.service.js";
import { LiveProvider, providerFromEnv, SimulatedProvider } from "../../src/messaging/providers.js";
import { ResendEmailSender } from "../../src/messaging/email-resend.js";
import { emailSenderFromEnv, MailtrapEmailSender, SendGridEmailSender } from "../../src/messaging/email-sender.js";
import { MetaWhatsAppClient } from "../../src/messaging/meta-whatsapp.js";
import { describeProviderError, TwilioClient, twilioSignature, validateTwilioSignature } from "../../src/messaging/twilio.js";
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
    expect((await service.dashboard()).channelModes).toEqual({ sms: "live", whatsapp: "live", email: "live", push: "simulation" });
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

describe("email providers", () => {
  const mail = { to: "ana@example.co", subject: "Aviso", text: "Hola", html: "<p>Hola</p>", idempotencyKey: "m1" };

  it("sends through Twilio Email (SendGrid) with a verified sender", async () => {
    const calls: Array<{ url: string; auth: string; body: Record<string, unknown> }> = [];
    const fetchMock = vi.fn(async (url: string, init: RequestInit) => {
      calls.push({ url, auth: String((init.headers as Record<string, string>).Authorization), body: JSON.parse(String(init.body)) });
      return new Response(null, { status: 202, headers: { "x-message-id": "sg_abc" } });
    }) as unknown as typeof fetch;
    const sender = emailSenderFromEnv({ EMAIL_PROVIDER: "sendgrid", SENDGRID_API_KEY: "SG.x", EMAIL_FROM: "PrevIA <avisos@x.co>" }, fetchMock)!;
    expect(await sender.send(mail)).toBe("sg_abc");
    expect(calls[0].url).toBe("https://api.sendgrid.com/v3/mail/send");
    expect(calls[0].auth).toBe("Bearer SG.x");
    expect(calls[0].body).toMatchObject({ from: { email: "avisos@x.co", name: "PrevIA" },
      personalizations: [{ to: [{ email: "ana@example.co" }] }],
      content: [{ type: "text/plain", value: "Hola" }, { type: "text/html", value: "<p>Hola</p>" }] });
  });

  it("maps SendGrid limits and sender errors to readable, classified failures", async () => {
    const make = (status: number) => emailSenderFromEnv({ SENDGRID_API_KEY: "SG.x", EMAIL_FROM: "a@x.co" },
      (async () => new Response("{}", { status })) as unknown as typeof fetch)!;
    await expect(make(429).send(mail)).rejects.toMatchObject({ code: "email_http_429", retryable: true });
    await expect(make(403).send(mail)).rejects.toMatchObject({ code: "email_http_403", retryable: false });
    expect(describeProviderError("email_http_403")).toMatch(/remitente/);
  });

  it("picks the provider by EMAIL_PROVIDER, SendGrid by default, and stays simulated on unknown values", () => {
    const both = { SENDGRID_API_KEY: "SG.x", RESEND_API_KEY: "re_x", EMAIL_FROM: "a@x.co" };
    expect(emailSenderFromEnv(both)).toBeInstanceOf(SendGridEmailSender);
    expect(emailSenderFromEnv({ ...both, EMAIL_PROVIDER: "resend" })).toBeInstanceOf(ResendEmailSender);
    expect(emailSenderFromEnv({ EMAIL_PROVIDER: "mailtrap", MAILTRAP_API_TOKEN: "mt_x", EMAIL_FROM: "a@x.co" })).toBeInstanceOf(MailtrapEmailSender);
    expect(emailSenderFromEnv({ RESEND_API_KEY: "re_x", EMAIL_FROM: "a@x.co" })).toBeInstanceOf(ResendEmailSender);
    expect(emailSenderFromEnv({ ...both, EMAIL_PROVIDER: "mailgun" })).toBeNull();
    expect(emailSenderFromEnv({ EMAIL_FROM: "a@x.co" })).toBeNull();
  });

  it("builds the Meta WhatsApp Cloud API client from environment settings", () => {
    const client = new MetaWhatsAppClient({
      accessToken: "meta_x", phoneNumberId: "123", apiVersion: "v21.0", templateName: "risk_alert", templateLanguage: "es",
    });
    expect(client.canSend).toBe(true);
  });
});

describe("trial account limits", () => {
  it("stops right away on an unverified trial recipient and shows the reason in the dashboard", async () => {
    const { fetchMock } = twilioMock(400, { code: 21608, message: "unverified" });
    const provider = new LiveProvider(new TwilioClient(base, fetchMock), null);
    const store = new MemoryMessageStore([{ householdId: "H1", propertyId: "P1", maskedPhone: null, verifiedPhoneMasked: "+57 *** *** 4567",
      email: null, riskLevel: "high", hazardLevel: null }]);
    store.allowed.add("H1:sms");
    store.recipients.set("H1:sms", "+573001234567");
    const queue = new InMemoryMessageQueue({ attempts: 5, backoffMs: 5, ratePerMinute: 1000, concurrency: 1 });
    const service = new MessagesService(store, queue, provider);
    await service.dispatch({ zoneId: "ZD-01", channels: ["sms"] }, "admin");
    service.onModuleInit();
    await queue.drain();
    const [message] = [...store.messages.values()];
    expect(message).toMatchObject({ status: "failed", lastError: "twilio_21608", attempts: 1 });
    const dashboard = await service.dashboard();
    expect(dashboard.failureReasons).toEqual([{ code: "twilio_21608", count: 1, message: expect.stringContaining("no está verificado en Twilio") }]);
    expect((await service.get(message.id)).lastErrorMessage).toMatch(/verificado en Twilio/);
  });

  it("does not retry permanent Twilio errors even when the HTTP status says retry (daily limit)", async () => {
    const { fetchMock } = twilioMock(429, { code: 63038 });
    const client = new TwilioClient(base, fetchMock);
    await expect(client.sendMessage({ channel: "whatsapp", to: "+573001234567", body: "x" })).rejects.toMatchObject({ code: "twilio_63038", retryable: false });
    const generic = new TwilioClient(base, twilioMock(429, {}).fetchMock);
    await expect(generic.sendMessage({ channel: "sms", to: "+573001234567", body: "x" })).rejects.toMatchObject({ retryable: true });
  });

  it("tells the family what failed when a trial account cannot send the code", async () => {
    const { PhonesService } = await import("../../src/phones/phones.service.js");
    const { MemoryPhoneStore } = await import("../phones/memory-phone-store.js");
    const { fetchMock } = twilioMock(400, { code: 21408 });
    const service = new PhonesService(new MemoryPhoneStore(), new TwilioClient(base, fetchMock));
    await expect(service.requestCode("u1", "3001234567")).rejects.toMatchObject({
      response: { code: "CODE_NOT_SENT", message: expect.stringContaining("Colombia") } });
  });
});
