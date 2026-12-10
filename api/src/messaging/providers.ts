import { randomUUID } from "node:crypto";
import type { MessageChannel } from "./templates/renderer.js";
import { ProviderError } from "./provider-error.js";

export { ProviderError };

export interface OutgoingMessage {
  id: string;
  channel: MessageChannel;
  recipientMasked: string | null;
  subject: string | null;
  text: string;
  html: string | null;
  /** Push only: the household whose devices receive the message, the queue priority (1 = critical) and the link to open. */
  householdId?: string;
  priority?: number;
  link?: string;
}

export interface SendResult {
  providerMessageId: string;
  /** Set when this one delivery was simulated although the provider is live for other channels. */
  simulated?: boolean;
}

export interface MessageProvider {
  /** True when NO channel reaches real people (full simulation). */
  readonly simulated: boolean;
  /** True when this channel is simulated. Optional: a provider without it is simulated or live for every channel. */
  simulatedFor?(channel: MessageChannel): boolean;
  send(message: OutgoingMessage): Promise<SendResult>;
}

/**
 * Simulated delivery for email, SMS and WhatsApp: nothing leaves the server.
 * `failureRate` (0..1, env MESSAGE_SIMULATED_FAILURE_RATE) makes some attempts fail so the retry and
 * failed-message views can be demonstrated. The last sends are kept in memory for the admin preview.
 */
export class SimulatedProvider implements MessageProvider {
  readonly simulated = true;
  readonly outbox: Array<OutgoingMessage & { providerMessageId: string; at: Date }> = [];

  constructor(private readonly failureRate = 0, private readonly random: () => number = Math.random) {}

  async send(message: OutgoingMessage): Promise<SendResult> {
    if (this.failureRate > 0 && this.random() < this.failureRate) {
      throw new ProviderError("simulated_transient_failure", true);
    }
    const providerMessageId = `sim_${randomUUID()}`;
    this.outbox.push({ ...message, providerMessageId, at: new Date() });
    if (this.outbox.length > 200) this.outbox.shift();
    return { providerMessageId };
  }
}

export function providerFromEnv(env: NodeJS.ProcessEnv): MessageProvider {
  // Real providers are out of scope while APP_MODE=simulation; production must plug one in explicitly.
  if (env.APP_MODE === "production" && env.MESSAGE_PROVIDER && env.MESSAGE_PROVIDER !== "simulated") {
    throw new Error(`MESSAGE_PROVIDER=${env.MESSAGE_PROVIDER} is not implemented yet`);
  }
  const rate = Number(env.MESSAGE_SIMULATED_FAILURE_RATE ?? 0);
  return new SimulatedProvider(Number.isFinite(rate) ? Math.min(1, Math.max(0, rate)) : 0);
}
