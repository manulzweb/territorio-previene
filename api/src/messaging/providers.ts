import { randomUUID } from "node:crypto";
import { Logger } from "@nestjs/common";
import type { MessageChannel } from "./templates/renderer.js";
import { type EmailSender, emailSenderFromEnv } from "./email-sender.js";
import { ProviderError } from "./provider-error.js";
import { TwilioClient, twilioConfigFromEnv } from "./twilio.js";
import { BrevoSmsClient, brevoSmsConfigFromEnv } from "./brevo-sms.js";
import { MetaWhatsAppClient, metaWhatsAppConfigFromEnv } from "./meta-whatsapp.js";

export { ProviderError };

export interface OutgoingMessage {
  id: string;
  channel: MessageChannel;
  recipientMasked: string | null;
  /** Full E.164 number or email address. Only lives in memory while sending: it is never stored or logged. */
  recipient?: string | null;
  subject: string | null;
  text: string;
  html: string | null;
  /** Values of the approved WhatsApp template ({{1}} zone, {{2}} risk level, {{3}} link). */
  whatsappTemplate?: Record<string, string>;
  householdId?: string;
  priority?: number;
  link?: string;
}

export interface SendResult {
  providerMessageId: string;
  simulated?: boolean;
}

export interface MessageProvider {
  /** True when NO channel reaches real people (full simulation). */
  readonly simulated: boolean;
  /** True when this channel is simulated (it has no real sender configured). */
  simulatedFor(channel: MessageChannel): boolean;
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

  simulatedFor() { return true; }

  async send(message: OutgoingMessage): Promise<SendResult> {
    if (this.failureRate > 0 && this.random() < this.failureRate) {
      throw new ProviderError("simulated_transient_failure", true);
    }
    const providerMessageId = `sim_${randomUUID()}`;
    const { recipient: _discard, ...safe } = message;
    this.outbox.push({ ...safe, providerMessageId, at: new Date() });
    if (this.outbox.length > 200) this.outbox.shift();
    return { providerMessageId };
  }
}

/**
 * Real delivery: SMS and WhatsApp through Twilio, email through Twilio Email (SendGrid) or Resend. A channel without a configured sender
 * stays simulated (and is marked as such), so a partial setup never fails silently.
 */
export class LiveProvider implements MessageProvider {
  constructor(
    private readonly twilio: TwilioClient | null,
    private readonly email: EmailSender | null,
    private readonly fallback: SimulatedProvider = new SimulatedProvider(),
    private readonly brevoSms: BrevoSmsClient | null = null,
    private readonly metaWhatsApp: MetaWhatsAppClient | null = null,
  ) {}

  get simulated() {
    return (["sms", "whatsapp", "email"] as const).every((c) => this.simulatedFor(c));
  }

  simulatedFor(channel: MessageChannel) {
    if (channel === "push") return true;
    if (channel === "email") return !this.email;
    return channel === "sms" ? !(this.twilio?.canSendSms || this.brevoSms?.canSend) : !(this.twilio?.canSendWhatsapp || this.metaWhatsApp?.canSend);
  }

  async send(message: OutgoingMessage): Promise<SendResult> {
    if (this.simulatedFor(message.channel)) return this.fallback.send(message);
    if (!message.recipient) throw new ProviderError("no_verified_recipient", false);
    if (message.channel === "email") {
      const id = await this.email!.send({ to: message.recipient, subject: message.subject ?? "PrevIA",
        text: message.text, html: message.html, idempotencyKey: message.id });
      return { providerMessageId: id };
    }
    const channel = message.channel === "sms" || message.channel === "whatsapp" ? message.channel : "sms";
    if (channel === "sms" && this.brevoSms?.canSend) {
      return { providerMessageId: await this.brevoSms.sendSms(message.recipient, message.text) };
    }
    if (channel === "whatsapp" && this.metaWhatsApp?.canSend) {
      return { providerMessageId: await this.metaWhatsApp.sendMessage(message.recipient, message.text, message.whatsappTemplate) };
    }
    const sid = await this.twilio!.sendMessage({ channel, to: message.recipient, body: message.text,
      whatsappTemplate: message.whatsappTemplate });
    return { providerMessageId: sid };
  }
}

export function providerFromEnv(env: NodeJS.ProcessEnv, fetchImpl: typeof fetch = fetch): MessageProvider {
  const rate = Number(env.MESSAGE_SIMULATED_FAILURE_RATE ?? 0);
  const simulated = new SimulatedProvider(Number.isFinite(rate) ? Math.min(1, Math.max(0, rate)) : 0);
  // Real delivery needs APP_MODE=production and credentials. Without them everything is simulated and marked "PRUEBA".
  if (env.APP_MODE !== "production" || env.MESSAGE_PROVIDER === "simulated") return simulated;
  const twilioConfig = twilioConfigFromEnv(env);
  const brevoSms = env.SMS_PROVIDER === "brevo" ? brevoSmsConfigFromEnv(env) : null;
  const metaWhatsApp = env.WHATSAPP_PROVIDER === "meta" ? metaWhatsAppConfigFromEnv(env) : null;
  const email = emailSenderFromEnv(env, fetchImpl);
  if (!twilioConfig && !brevoSms && !metaWhatsApp && !email) {
    new Logger("MessageProvider").warn("APP_MODE=production but no Twilio/email credentials: messages are SIMULATED");
    return simulated;
  }
  return new LiveProvider(twilioConfig ? new TwilioClient(twilioConfig, fetchImpl) : null, email, simulated,
    brevoSms ? new BrevoSmsClient(brevoSms, fetchImpl) : null,
    metaWhatsApp ? new MetaWhatsAppClient(metaWhatsApp, fetchImpl) : null);
}
