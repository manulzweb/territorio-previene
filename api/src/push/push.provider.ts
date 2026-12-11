import { randomUUID } from "node:crypto";
import { ProviderError } from "../messaging/provider-error.js";
import type { MessageProvider, OutgoingMessage, SendResult } from "../messaging/providers.js";
import type { MessageChannel } from "../messaging/templates/renderer.js";
import type { RiskLevel } from "../messaging/risk-copy.js";
import type { PushPayload, PushService } from "./push.service.js";

const LEVEL_BY_PRIORITY: Record<number, RiskLevel> = { 1: "critical", 2: "high", 3: "medium", 4: "low" };

/**
 * Adds the `push` channel to whatever provider the queue already uses: email, SMS and WhatsApp keep going to `base`,
 * push goes to the household's registered devices. Without VAPID keys push is simulated through `base` (it lands in the
 * admin preview outbox and the message ends as `sent_simulated`), exactly like the other channels in simulation.
 */
export class PushRoutingProvider implements MessageProvider {
  constructor(private readonly base: MessageProvider, private readonly push: PushService) {}

  /** Simulated only when nothing reaches real people. */
  get simulated() { return this.base.simulated && !this.push.live; }

  simulatedFor(channel: MessageChannel) {
    if (channel === "push") return !this.push.live;
    return this.base.simulatedFor?.(channel) ?? this.base.simulated;
  }

  async send(message: OutgoingMessage): Promise<SendResult> {
    if (message.channel !== "push") return this.base.send(message);
    if (!message.householdId) throw new ProviderError("no_active_subscription", false);
    const payload: PushPayload = {
      title: message.subject ?? "PrevIA",
      body: message.text,
      // Same-origin path: the service worker only opens links of this site.
      url: "/family",
      level: LEVEL_BY_PRIORITY[message.priority ?? 3] ?? "medium",
      // One tag per message: two different alerts both stay visible, a retry of the same one does not duplicate.
      tag: message.id.slice(0, 8),
    };
    const outcome = await this.push.deliver(message.householdId, payload);
    if (!this.push.live) {
      // Same record the other simulated channels leave, so the admin can see what the family would have received.
      const { providerMessageId } = await this.simulatedFallback(message);
      return { providerMessageId, simulated: true };
    }
    return { providerMessageId: `push_${randomUUID().slice(0, 8)}_${outcome.delivered}`, simulated: false };
  }

  private async simulatedFallback(message: OutgoingMessage): Promise<SendResult> {
    return this.base.send(message);
  }
}
