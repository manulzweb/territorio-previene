import { describe, expect, it } from "vitest";
import type { HouseholdRow } from "../../src/messaging/audience.js";
import { InMemoryMessageQueue } from "../../src/messaging/memory.queue.js";
import { MessagesService } from "../../src/messaging/messages.service.js";
import { ProviderError, SimulatedProvider } from "../../src/messaging/providers.js";
import { MemoryMessageStore } from "./memory-store.js";

/** `consent` lists the channels ConsentService allows for the household (default: SMS). */
const household = (id: string, riskLevel: string, over: Partial<HouseholdRow> & { consent?: string[] } = {}) => ({
  householdId: id, propertyId: `INM-${id}`, maskedPhone: "314***0000", email: null, riskLevel, hazardLevel: null,
  consent: ["sms"], ...over,
});

function setup(households: Array<HouseholdRow & { consent: string[] }>, provider = new SimulatedProvider(), attempts = 3) {
  const store = new MemoryMessageStore(households);
  for (const h of households) for (const c of h.consent) store.allowed.add(`${h.householdId}:${c}`);
  const queue = new InMemoryMessageQueue({ attempts, backoffMs: 5, ratePerMinute: 1000, concurrency: 1 });
  const service = new MessagesService(store, queue, provider);
  return { store, queue, service, provider };
}

describe("MessagesService", () => {
  it("queues only households with consent and sends critical ones first", async () => {
    const { store, queue, service, provider } = setup([
      household("1", "low"), household("2", "critical"), household("3", "high", { consent: [] }),
      household("4", "medium", { maskedPhone: null }),
    ]);
    const dispatch = await service.dispatch({ zoneId: "ZD-01", channels: ["sms"] }, "admin-1");
    expect(dispatch).toMatchObject({ messagesQueued: 2, skippedWithoutConsent: 2, householdsTotal: 4, simulated: true,
      byLevel: { critical: 1, low: 1, high: 0, medium: 0 } });
    service.onModuleInit();
    await queue.drain();
    expect(provider.outbox.map((m) => m.text.match(/riesgo (\w+)/)?.[1])).toEqual(["CRITICO", "BAJO"]);
    expect([...store.messages.values()].every((m) => m.status === "sent_simulated")).toBe(true);
    const dashboard = await service.dashboard();
    expect(dashboard.totals).toEqual({ pending: 0, sent: 2, failed: 0, cancelled: 0 });
    expect(dashboard.mode).toBe("simulation");
  });

  it("filters by minimum level", async () => {
    const { service } = setup([household("1", "low"), household("2", "critical"), household("3", "high")]);
    const dispatch = await service.dispatch({ zoneId: "ZD-01", channels: ["sms"], minLevel: "high" }, "a");
    expect(dispatch.messagesQueued).toBe(2);
  });

  it("cancels a queued message when consent is withdrawn before sending", async () => {
    const { store, queue, service, provider } = setup([household("1", "high")]);
    await service.dispatch({ zoneId: "ZD-01", channels: ["sms"] }, "a");
    store.withdrawn.add("1:sms");
    service.onModuleInit();
    await queue.drain();
    expect(provider.outbox).toHaveLength(0);
    expect([...store.messages.values()][0]).toMatchObject({ status: "cancelled", lastError: "consent_withdrawn" });
  });

  it("retries transient failures, marks the message failed after the last attempt and lets the admin retry", async () => {
    let fail = true;
    const provider = new SimulatedProvider(1, () => (fail ? 0 : 1));
    const { store, queue, service } = setup([household("1", "critical")], provider);
    await service.dispatch({ zoneId: "ZD-01", channels: ["sms"] }, "a");
    service.onModuleInit();
    await queue.drain();
    const [message] = store.messages.values();
    expect(message).toMatchObject({ status: "failed", attempts: 3, lastError: "simulated_transient_failure" });
    expect((await service.dashboard()).totals.failed).toBe(1);

    fail = false;
    await service.retry(message.id);
    await queue.drain();
    expect(store.messages.get(message.id)).toMatchObject({ status: "sent_simulated", lastError: null });
    await expect(service.retry(message.id)).rejects.toThrow("fallidos");
  });

  it("does not retry permanent provider errors", async () => {
    const provider = new SimulatedProvider();
    provider.send = async () => { throw new ProviderError("invalid_recipient", false); };
    const { store, queue, service } = setup([household("1", "high")], provider, 5);
    await service.dispatch({ zoneId: "ZD-01", channels: ["sms"] }, "a");
    service.onModuleInit();
    await queue.drain();
    expect([...store.messages.values()][0]).toMatchObject({ status: "failed", attempts: 1, lastError: "invalid_recipient" });
  });

  it("dispatches from an approved notification and rejects drafts", async () => {
    const { store, service } = setup([household("1", "high")]);
    store.notifications.set("n-draft", { zoneId: "ZD-01", status: "draft" });
    store.notifications.set("n-ok", { zoneId: "ZD-01", status: "sent_simulated" });
    await expect(service.dispatch({ notificationId: "n-draft", channels: ["sms"] }, "a")).rejects.toThrow("aprobada");
    expect((await service.dispatch({ notificationId: "n-ok", channels: ["sms"] }, "a")).notificationId).toBe("n-ok");
    await expect(service.dispatch({ zoneId: "NOPE", channels: ["sms"] }, "a")).rejects.toThrow("Zona");
  });

  it("returns the rendered HTML for an email message", async () => {
    const { store, service } = setup([household("1", "critical", { email: "ana@example.co", consent: ["sms", "email"] })]);
    await service.dispatch({ zoneId: "ZD-01", channels: ["email", "sms"] }, "a");
    const [email] = [...store.messages.values()].filter((m) => m.channel === "email");
    expect(email.recipientMasked).toBe("a***@example.co");
    const detail = await service.get(email.id);
    expect(detail.html).toContain("Ladera Norte");
    expect(detail.subject).toContain("crítico");
  });
});
