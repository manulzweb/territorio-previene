import { describe, expect, it, vi } from "vitest";
import type { HouseholdRow } from "../../src/messaging/audience.js";
import { InMemoryMessageQueue } from "../../src/messaging/memory.queue.js";
import { MessagesService } from "../../src/messaging/messages.service.js";
import { SimulatedProvider } from "../../src/messaging/providers.js";
import { PushRoutingProvider } from "../../src/push/push.provider.js";
import { PushService } from "../../src/push/push.service.js";
import { PushDeliveryError, type PushSender } from "../../src/push/web-push-sender.js";
import { MemoryMessageStore } from "../messaging/memory-store.js";
import { MemoryPushStore } from "./memory-push-store.js";

const b64 = (n: number) => Buffer.alloc(n, 5).toString("base64url");
const VAPID = { publicKey: b64(65), privateKey: b64(32), subject: "mailto:ops@example.test" };
const device = (path: string) => ({ subscription: { endpoint: `https://fcm.googleapis.com/send/${path}`, keys: { p256dh: b64(65), auth: b64(16) } } });

const household = (id: string, riskLevel: string, pushDevices = 1): HouseholdRow => ({
  householdId: id, propertyId: `INM-${id}`, maskedPhone: null, email: null, riskLevel, hazardLevel: null, pushDevices,
});

async function setup(sender: PushSender | null, households: HouseholdRow[]) {
  const pushStore = new MemoryPushStore({ "u-1": { ingestionId: "ing", householdId: "1" }, "u-2": { ingestionId: "ing", householdId: "2" } });
  const push = new PushService(pushStore, sender, sender ? VAPID : null);
  const base = new SimulatedProvider();
  const provider = new PushRoutingProvider(base, push);
  const store = new MemoryMessageStore(households);
  for (const h of households) store.allowed.add(`${h.householdId}:push`);
  const queue = new InMemoryMessageQueue({ attempts: 3, backoffMs: 5, ratePerMinute: 1000, concurrency: 1 });
  const service = new MessagesService(store, queue, provider);
  return { pushStore, push, base, provider, store, queue, service };
}

describe("push through the message queue", () => {
  it("sends critical households first, with high urgency, and reports delivered messages as sent", async () => {
    const sender: PushSender = { send: vi.fn(async () => undefined) };
    const { push, store, queue, service } = await setup(sender, [household("1", "low"), household("2", "critical")]);
    await push.subscribe("u-1", device("a"));
    await push.subscribe("u-2", device("b"));
    const dispatch = await service.dispatch({ zoneId: "ZD-01", channels: ["push"] }, "admin");
    expect(dispatch).toMatchObject({ messagesQueued: 2, simulated: false });
    service.onModuleInit();
    await queue.drain();
    const calls = vi.mocked(sender.send).mock.calls;
    expect(calls.map((c) => c[0].endpoint.split("/").pop())).toEqual(["b", "a"]);
    expect(calls[0][2]).toMatchObject({ urgency: "high" });
    expect(JSON.parse(calls[0][1])).toMatchObject({ level: "critical", url: "/family", title: expect.stringContaining("PrevIA") });
    expect([...store.messages.values()].map((m) => m.status)).toEqual(["sent", "sent"]);
    expect([...store.messages.values()][0].recipientMasked).toBe("1 celular");
  });

  it("retries a transient push failure and ends failed after the last attempt", async () => {
    const sender: PushSender = { send: vi.fn(async () => { throw new PushDeliveryError(503); }) };
    const { push, store, queue, service } = await setup(sender, [household("1", "high")]);
    await push.subscribe("u-1", device("a"));
    await service.dispatch({ zoneId: "ZD-01", channels: ["push"] }, "admin");
    service.onModuleInit();
    await queue.drain();
    expect(sender.send).toHaveBeenCalledTimes(3);
    expect([...store.messages.values()][0]).toMatchObject({ status: "failed", attempts: 3, lastError: "push_transient_failure" });
  });

  it("a 410 removes the device and fails the message at once without retries", async () => {
    const sender: PushSender = { send: vi.fn(async () => { throw new PushDeliveryError(410); }) };
    const { push, pushStore, store, queue, service } = await setup(sender, [household("1", "high")]);
    await push.subscribe("u-1", device("a"));
    await service.dispatch({ zoneId: "ZD-01", channels: ["push"] }, "admin");
    service.onModuleInit();
    await queue.drain();
    expect(sender.send).toHaveBeenCalledTimes(1);
    expect([...store.messages.values()][0]).toMatchObject({ status: "failed", lastError: "subscription_expired" });
    expect(await pushStore.devices("1")).toEqual([]);
  });

  it("without VAPID keys the message is simulated and lands in the admin outbox", async () => {
    const { push, base, store, queue, service } = await setup(null, [household("1", "critical")]);
    await push.subscribe("u-1", { simulated: true });
    const dispatch = await service.dispatch({ zoneId: "ZD-01", channels: ["push"] }, "admin");
    expect(dispatch.simulated).toBe(true);
    service.onModuleInit();
    await queue.drain();
    expect([...store.messages.values()][0]).toMatchObject({ status: "sent_simulated", simulated: true });
    expect(base.outbox).toHaveLength(1);
    expect(base.outbox[0].subject).toContain("[PRUEBA]");
    expect((await service.dashboard()).channelModes.push).toBe("simulation");
  });

  it("skips households without a registered device even when consent exists", async () => {
    const { service } = await setup(null, [household("1", "high", 0)]);
    expect(await service.dispatch({ zoneId: "ZD-01", channels: ["push"] }, "admin")).toMatchObject({ messagesQueued: 0, skippedWithoutConsent: 1 });
  });

  it("keeps email, SMS and WhatsApp on the base provider", async () => {
    const { provider, base } = await setup(null, []);
    await provider.send({ id: "m", channel: "sms", recipientMasked: null, subject: null, text: "hola", html: null });
    expect(base.outbox).toHaveLength(1);
    expect(provider.simulatedFor("sms")).toBe(true);
  });
});
