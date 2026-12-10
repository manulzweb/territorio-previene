import type { FamilyHousehold, PushDevice, PushStore } from "../../src/push/push.store.js";
import type { PushSubscriptionInput } from "../../src/push/subscription.js";

/** Test double of PgPushStore with the same device and consent rules. */
export class MemoryPushStore implements PushStore {
  devicesById = new Map<string, PushDevice & { userId: string; active: boolean; reason?: string }>();
  consent = new Map<string, boolean>();
  private seq = 0;

  constructor(private readonly users: Record<string, FamilyHousehold> = { "family-1": { ingestionId: "ing-1", householdId: "H1" } }) {}

  async householdOf(userId: string) { return this.users[userId] ?? null; }
  private active(householdId: string) { return [...this.devicesById.values()].filter((d) => d.active && d.householdId === householdId); }
  async devices(householdId: string) { return this.active(householdId).map(({ userId: _u, active: _a, reason: _r, ...d }) => d); }

  async subscribe(h: FamilyHousehold, userId: string, input: PushSubscriptionInput, label: string) {
    for (const d of this.devicesById.values()) if (d.active && d.endpoint === input.endpoint) Object.assign(d, { active: false, reason: "replaced" });
    const id = `dev-${++this.seq}`;
    this.devicesById.set(id, { id, householdId: h.householdId, endpoint: input.endpoint, p256dh: input.p256dh, auth: input.auth,
      deviceLabel: label, simulated: input.simulated, userId, active: true });
    this.consent.set(h.householdId, true);
    return { devices: this.active(h.householdId).length };
  }

  async unsubscribe(h: FamilyHousehold, endpoint: string | null) {
    for (const d of this.active(h.householdId)) if (!endpoint || d.endpoint === endpoint) Object.assign(d, { active: false, reason: "user_unsubscribed" });
    const devices = this.active(h.householdId).length;
    if (!devices) this.consent.set(h.householdId, false);
    return { devices };
  }

  async markDelivered(id: string) { this.devicesById.get(id)!.reason = undefined; }
  async expire(id: string, reason: string) {
    const d = this.devicesById.get(id)!;
    Object.assign(d, { active: false, reason });
    if (!this.active(d.householdId).length) this.consent.set(d.householdId, false);
  }
  async markError() { /* the error code is only informational */ }
  async consented(h: FamilyHousehold) { return this.consent.get(h.householdId) === true; }
}
