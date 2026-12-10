import { buildStats } from "../../src/messaging/pg-message.store.js";
import type { DispatchRecord, MessageFilter, MessageRecord, MessageStore, ZoneAudience } from "../../src/messaging/message-store.js";
import type { MessageChannel } from "../../src/messaging/templates/renderer.js";
import { type HouseholdRow, toCandidate } from "../../src/messaging/audience.js";

/** Test double of PgMessageStore with the same state transitions. */
export class MemoryMessageStore implements MessageStore {
  messages = new Map<string, MessageRecord>();
  dispatches: DispatchRecord[] = [];
  /** "householdId:channel" pairs ConsentService would allow. */
  allowed = new Set<string>();
  withdrawn = new Set<string>();
  notifications = new Map<string, { zoneId: string; status: string }>();

  constructor(private readonly households: HouseholdRow[], private readonly zone = { id: "ZD-01", name: "Ladera Norte" }) {}

  /** householdId → full contact per channel, as PgMessageStore.resolveRecipient would find it. */
  recipients = new Map<string, string>();
  deliveries: Array<{ providerMessageId: string; status: string; errorCode: string | null }> = [];

  async resolveRecipient(m: MessageRecord) { return this.recipients.get(`${m.householdId}:${m.channel}`) ?? null; }
  async applyDeliveryStatus(providerMessageId: string, status: string, errorCode: string | null) {
    const m = [...this.messages.values()].find((x) => x.providerMessageId === providerMessageId);
    if (!m) return false;
    this.deliveries.push({ providerMessageId, status, errorCode });
    if (status === "undelivered" || status === "failed") Object.assign(m, { status: "failed", lastError: `twilio_${errorCode}` });
    return true;
  }

  async zoneAudience(zoneId: string, channels: readonly MessageChannel[], live: ReadonlySet<MessageChannel> = new Set()): Promise<ZoneAudience | null> {
    if (zoneId !== this.zone.id) return null;
    return {
      ingestionId: "11111111-1111-1111-1111-111111111111", zoneName: this.zone.name,
      householdsTotal: this.households.length,
      candidates: this.households.flatMap((h) => channels.map((c) => toCandidate(h, c, this.allowed.has(`${h.householdId}:${c}`), live.has(c)))),
    };
  }
  async notificationZone(id: string) { return this.notifications.get(id) ?? null; }
  async createDispatch(d: DispatchRecord, ms: MessageRecord[]) {
    this.dispatches.unshift(d);
    for (const m of ms) this.messages.set(m.id, { ...m });
  }
  async get(id: string) { return this.messages.get(id) ?? null; }
  async beginAttempt(id: string) {
    const m = this.messages.get(id);
    if (!m || !["queued", "sending", "failed"].includes(m.status)) return null;
    Object.assign(m, { status: "sending", attempts: m.attempts + 1, updatedAt: new Date() });
    return { ...m };
  }
  async consentStillValid(m: MessageRecord) { return !this.withdrawn.has(`${m.householdId}:${m.channel}`); }
  async markSent(id: string, status: "sent" | "sent_simulated", providerMessageId: string) {
    Object.assign(this.messages.get(id)!, { status, providerMessageId, sentAt: new Date(), lastError: null });
  }
  async markFailure(id: string, code: string, final: boolean) {
    Object.assign(this.messages.get(id)!, { lastError: code, status: final ? "failed" : "sending",
      failedAt: final ? new Date() : null });
  }
  async cancel(id: string, code: string) { Object.assign(this.messages.get(id)!, { status: "cancelled", lastError: code }); }
  async requeue(id: string) {
    const m = this.messages.get(id);
    if (!m || m.status !== "failed") return null;
    Object.assign(m, { status: "queued", attempts: 0, lastError: null, failedAt: null });
    return { ...m };
  }
  async list(f: MessageFilter) {
    const all = [...this.messages.values()].filter((m) => (!f.status || m.status === f.status)
      && (!f.channel || m.channel === f.channel) && (!f.dispatchId || m.dispatchId === f.dispatchId));
    return { items: all.slice(f.offset, f.offset + f.limit), total: all.length };
  }
  async stats() {
    return buildStats([...this.messages.values()].map((m) => ({ channel: m.channel, status: m.status, level: m.riskLevel, n: 1 })),
      { sent: 0, failed: 0 });
  }
  async recentDispatches(limit: number) { return this.dispatches.slice(0, limit); }
}
