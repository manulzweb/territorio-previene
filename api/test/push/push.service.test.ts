import { describe, expect, it, vi } from "vitest";
import { ProviderError } from "../../src/messaging/provider-error.js";
import { PushService } from "../../src/push/push.service.js";
import { parseSubscription } from "../../src/push/subscription.js";
import { vapidFromEnv } from "../../src/push/vapid.js";
import { PushDeliveryError, type PushSender, WebPushSender } from "../../src/push/web-push-sender.js";
import { MemoryPushStore } from "./memory-push-store.js";

const b64 = (bytes: number) => Buffer.alloc(bytes, 7).toString("base64url");
const VAPID = { publicKey: b64(65), privateKey: b64(32), subject: "mailto:ops@example.test" };
const sub = (host = "fcm.googleapis.com", path = "abc") => ({
  subscription: { endpoint: `https://${host}/send/${path}`, keys: { p256dh: b64(65), auth: b64(16) } },
});

const okSender = () => ({ send: vi.fn(async () => undefined) }) satisfies PushSender;

function setup(sender: PushSender | null = okSender()) {
  const store = new MemoryPushStore();
  const service = new PushService(store, sender, sender ? VAPID : null);
  return { store, service, sender };
}

describe("parseSubscription", () => {
  it("accepts a subscription of a known push service", () => {
    expect(parseSubscription(sub(), { allowSimulated: false })).toMatchObject({ simulated: false, p256dh: b64(65) });
  });
  it.each([
    ["http endpoint", { subscription: { endpoint: "http://fcm.googleapis.com/x", keys: sub().subscription.keys } }],
    ["internal host (SSRF)", sub("169.254.169.254")],
    ["lookalike host", sub("fcm.googleapis.com.evil.test")],
    ["bad keys", { subscription: { endpoint: sub().subscription.endpoint, keys: { p256dh: "x", auth: "y" } } }],
    ["empty body", {}],
  ])("rejects %s", (_name, body) => {
    expect(() => parseSubscription(body, { allowSimulated: false })).toThrow();
  });
  it("only allows demo devices while push is not configured", () => {
    expect(parseSubscription({ simulated: true }, { allowSimulated: true })).toMatchObject({ simulated: true });
    expect(() => parseSubscription({ simulated: true }, { allowSimulated: false })).toThrow();
  });
});

describe("vapidFromEnv", () => {
  it("returns null unless the three values are valid", () => {
    expect(vapidFromEnv({})).toBeNull();
    expect(vapidFromEnv({ VAPID_PUBLIC_KEY: "x", VAPID_PRIVATE_KEY: "y", VAPID_SUBJECT: "mailto:a@b.co" })).toBeNull();
    expect(vapidFromEnv({ VAPID_PUBLIC_KEY: VAPID.publicKey, VAPID_PRIVATE_KEY: VAPID.privateKey, VAPID_SUBJECT: "nope" })).toBeNull();
    expect(vapidFromEnv({ VAPID_PUBLIC_KEY: VAPID.publicKey, VAPID_PRIVATE_KEY: VAPID.privateKey, VAPID_SUBJECT: VAPID.subject })).toEqual(VAPID);
  });
});

describe("WebPushSender (web-push mocked)", () => {
  it("configures VAPID, sends with TTL and urgency, and maps failures to PushDeliveryError", async () => {
    const lib = { setVapidDetails: vi.fn(), sendNotification: vi.fn(async () => ({})) };
    const sender = new WebPushSender(VAPID, lib as never);
    expect(lib.setVapidDetails).toHaveBeenCalledWith(VAPID.subject, VAPID.publicKey, VAPID.privateKey);
    await sender.send({ endpoint: "https://fcm.googleapis.com/x", p256dh: "p", auth: "a" }, "{}", { ttl: 60, urgency: "high" });
    expect(lib.sendNotification).toHaveBeenCalledWith({ endpoint: "https://fcm.googleapis.com/x", keys: { p256dh: "p", auth: "a" } }, "{}",
      expect.objectContaining({ TTL: 60, urgency: "high" }));
    lib.sendNotification.mockRejectedValueOnce(Object.assign(new Error("gone"), { statusCode: 410 }));
    await expect(sender.send({ endpoint: "e", p256dh: "p", auth: "a" }, "{}", { ttl: 1, urgency: "low" }))
      .rejects.toMatchObject({ statusCode: 410, gone: true, transient: false });
  });
});

describe("PushService", () => {
  it("subscribes a family device, records consent and reports status", async () => {
    const { service } = setup();
    expect(await service.status("family-1")).toMatchObject({ mode: "live", publicKey: VAPID.publicKey, enabled: false, devices: 0 });
    await service.subscribe("family-1", sub(), "Mozilla/5.0 (Linux; Android 14) Chrome/120 Mobile Safari/537.36");
    expect(await service.status("family-1")).toMatchObject({ enabled: true, devices: 1 });
  });

  it("turning the last device off withdraws push consent", async () => {
    const { service, store } = setup();
    await service.subscribe("family-1", sub(), undefined);
    await service.unsubscribe("family-1", sub().subscription.endpoint);
    expect(await service.status("family-1")).toMatchObject({ enabled: false, devices: 0 });
    expect(store.consent.get("H1")).toBe(false);
  });

  it("removes a device the push service reports as gone (410) and still delivers to the others", async () => {
    const sender: PushSender = { send: vi.fn(async (t) => { if (t.endpoint.endsWith("/old")) throw new PushDeliveryError(410); }) };
    const { service, store } = setup(sender);
    await service.subscribe("family-1", sub("fcm.googleapis.com", "old"));
    await service.subscribe("family-1", sub("updates.push.services.mozilla.com", "new"));
    const outcome = await service.deliver("H1", { title: "t", body: "b", url: "/family", level: "critical" });
    expect(outcome).toMatchObject({ delivered: 1, expired: 1 });
    expect((await store.devices("H1")).map((d) => d.endpoint)).toEqual(["https://updates.push.services.mozilla.com/send/new"]);
    expect(sender.send).toHaveBeenCalledWith(expect.anything(), expect.stringContaining('"critical"'), expect.objectContaining({ urgency: "high" }));
  });

  it("fails without retry when every device expired, and with retry on transient errors", async () => {
    const gone: PushSender = { send: async () => { throw new PushDeliveryError(404); } };
    const a = setup(gone);
    await a.service.subscribe("family-1", sub());
    await expect(a.service.deliver("H1", { title: "t", body: "b", url: "/" })).rejects.toMatchObject({ code: "subscription_expired", retryable: false });
    await expect(a.service.deliver("H1", { title: "t", body: "b", url: "/" })).rejects.toMatchObject({ code: "no_active_subscription", retryable: false });

    const flaky: PushSender = { send: async () => { throw new PushDeliveryError(503); } };
    const b = setup(flaky);
    await b.service.subscribe("family-1", sub());
    await expect(b.service.deliver("H1", { title: "t", body: "b", url: "/" })).rejects.toMatchObject({ code: "push_transient_failure", retryable: true });
    expect((await b.store.devices("H1"))).toHaveLength(1); // transient errors keep the device
  });

  it("simulation: demo devices work without VAPID keys, nothing is sent, real subscriptions are refused", async () => {
    const { service } = setup(null);
    await expect(service.subscribe("family-1", sub())).rejects.toThrow();
    await service.subscribe("family-1", { simulated: true });
    expect(await service.status("family-1")).toMatchObject({ mode: "simulation", publicKey: null, enabled: true, devices: 1 });
    expect(await service.sendTest("family-1")).toMatchObject({ simulated: true, sent: 1, notification: { test: true } });
  });

  it("the test button needs an active device and a linked household", async () => {
    const { service } = setup();
    await expect(service.sendTest("family-1")).rejects.toThrow("Primero active");
    await expect(service.status("stranger")).rejects.toThrow();
    expect(ProviderError).toBeDefined();
  });
});
