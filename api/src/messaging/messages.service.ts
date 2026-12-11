import { randomUUID } from "node:crypto";
import { ConflictException, Inject, Injectable, Logger, NotFoundException, type OnApplicationShutdown,
  type OnModuleInit } from "@nestjs/common";
import { LEVEL_COPY, RISK_LEVELS, type RiskLevel } from "./risk-copy.js";
import { type DispatchRecord, MESSAGE_STORE, type MessageFilter, type MessageRecord,
  type MessageStore } from "./message-store.js";
import { MESSAGE_QUEUE, type MessageJob, type MessageQueue } from "./message-queue.port.js";
import { type MessageProvider, ProviderError } from "./providers.js";
import { describeProviderError, isPermanentProviderError } from "./twilio.js";
import { type MessageChannel, type RenderedMessage, renderMessage, TEMPLATE_VERSION } from "./templates/renderer.js";

export const MESSAGE_PROVIDER = Symbol("MESSAGE_PROVIDER");

export interface DispatchInput {
  zoneId?: string;
  notificationId?: string;
  channels: MessageChannel[];
  /** Only send to properties at or above this level (default: every level). */
  minLevel?: RiskLevel;
}

export function publicLink(env: NodeJS.ProcessEnv = process.env): string {
  const base = env.PUBLIC_APP_URL || env.BETTER_AUTH_URL || "http://localhost:5173";
  return new URL("/familia", base).toString();
}

export const serializeMessage = (m: MessageRecord) => ({
  id: m.id, dispatchId: m.dispatchId, householdId: m.householdId, propertyId: m.propertyId, zoneId: m.zoneId, zoneName: m.zoneName,
  channel: m.channel, riskLevel: m.riskLevel, priority: m.priority, templateId: m.templateId,
  templateVersion: m.templateVersion, subject: m.subject, bodyText: m.bodyText, recipientMasked: m.recipientMasked,
  status: m.status, attempts: m.attempts, lastError: m.lastError, lastErrorMessage: describeProviderError(m.lastError), simulated: m.simulated,
  queuedAt: m.queuedAt.toISOString(), updatedAt: m.updatedAt.toISOString(),
  sentAt: m.sentAt?.toISOString() ?? null, failedAt: m.failedAt?.toISOString() ?? null,
});

export const serializeDispatch = (d: DispatchRecord) => ({ ...d, createdAt: d.createdAt.toISOString() });

@Injectable()
export class MessagesService implements OnModuleInit, OnApplicationShutdown {
  private readonly logger = new Logger(MessagesService.name);

  constructor(
    @Inject(MESSAGE_STORE) private readonly store: MessageStore,
    @Inject(MESSAGE_QUEUE) private readonly queue: MessageQueue,
    @Inject(MESSAGE_PROVIDER) private readonly provider: MessageProvider,
  ) {}

  onModuleInit() {
    if (process.env.MESSAGE_WORKER !== "off") this.queue.start((job, attempt) => this.process(job, attempt));
    this.logger.log(`Message queue: ${this.queue.backend}, ${this.queue.settings.ratePerMinute}/min, `
      + `${this.queue.settings.attempts} attempts, provider ${this.provider.simulated ? "simulated" : "real"} `
      + `(sms ${this.mode("sms")}, whatsapp ${this.mode("whatsapp")}, email ${this.mode("email")})`);
  }

  async onApplicationShutdown() {
    await this.queue.close();
  }

  /** Builds one message per consenting household × channel, stores them and enqueues them by risk priority. */
  async dispatch(input: DispatchInput, actor: string) {
    let zoneId = input.zoneId;
    if (input.notificationId) {
      const notification = await this.store.notificationZone(input.notificationId);
      if (!notification) throw new NotFoundException("Notificación no disponible");
      if (!["approved", "sent_simulated"].includes(notification.status)) {
        throw new ConflictException("La notificación debe estar aprobada antes de encolar mensajes");
      }
      if (zoneId && zoneId !== notification.zoneId) throw new ConflictException("La zona no coincide con la notificación");
      zoneId = notification.zoneId;
    }
    if (!zoneId) throw new NotFoundException("Zona no disponible");
    const live = new Set(input.channels.filter((c) => !this.provider.simulatedFor(c)));
    const audience = await this.store.zoneAudience(zoneId, input.channels, live);
    if (!audience) throw new NotFoundException("Zona no disponible en la edición publicada");

    const minRank = RISK_LEVELS.indexOf(input.minLevel ?? "low");
    const inScope = audience.candidates.filter((c) => RISK_LEVELS.indexOf(c.riskLevel) >= minRank);
    // `eligible` already carries the ConsentService decision (Ley 1581 ledger, CONSENT_STRICT included).
    const eligible = inScope.filter((c) => c.eligible);
    const now = new Date();
    const dispatch: DispatchRecord = {
      id: randomUUID(), ingestionId: audience.ingestionId, zoneId, zoneName: audience.zoneName,
      channels: input.channels, notificationId: input.notificationId ?? null, requestedBy: actor,
      simulated: input.channels.every((c) => this.provider.simulatedFor(c)), householdsTotal: audience.householdsTotal,
      messagesQueued: eligible.length, skippedWithoutConsent: inScope.length - eligible.length, createdAt: now,
    };
    const link = publicLink();
    const messages: MessageRecord[] = eligible.map((c) => {
      const id = randomUUID();
      const rendered = renderMessage(c.channel, c.riskLevel, {
        zoneName: audience.zoneName, link, sentAt: now, messageId: id, simulated: this.provider.simulatedFor(c.channel),
      });
      return {
        id, dispatchId: dispatch.id, ingestionId: audience.ingestionId, householdId: c.householdId,
        propertyId: c.propertyId, zoneId, zoneName: audience.zoneName, channel: c.channel, riskLevel: c.riskLevel,
        priority: LEVEL_COPY[c.riskLevel].priority, templateId: rendered.templateId, templateVersion: TEMPLATE_VERSION,
        subject: rendered.subject, bodyText: rendered.text, recipientMasked: c.recipientMasked, status: "queued",
        attempts: 0, lastError: null, providerMessageId: null, simulated: this.provider.simulatedFor(c.channel), queuedAt: now,
        updatedAt: now, sentAt: null, failedAt: null,
      };
    });
    await this.store.createDispatch(dispatch, messages);
    await this.queue.enqueue(messages.map((m) => ({ messageId: m.id, priority: m.priority })));
    return {
      ...serializeDispatch(dispatch),
      byLevel: Object.fromEntries(RISK_LEVELS.map((l) => [l, messages.filter((m) => m.riskLevel === l).length])),
    };
  }

  /** Worker handler: one attempt for one message. Throwing asks the queue to retry with backoff. */
  async process(job: MessageJob, attempt: { number: number; final: boolean }) {
    const message = await this.store.beginAttempt(job.messageId);
    if (!message) return; // Sent, cancelled or deleted meanwhile: nothing to do.
    if (!(await this.store.consentStillValid(message))) {
      await this.store.cancel(message.id, "consent_withdrawn");
      return;
    }
    const rendered = this.rerender(message);
    const simulated = this.provider.simulatedFor(message.channel);
    try {
      // Real delivery only reaches a number or address the family verified; the full contact lives in memory just for this call.
      // Push has no address: the push provider reaches the household's registered devices.
      const needsRecipient = !simulated && message.channel !== "push";
      const recipient = needsRecipient ? await this.store.resolveRecipient(message) : null;
      if (needsRecipient && !recipient) throw new ProviderError("no_verified_recipient", false);
      const result = await this.provider.send({
        id: message.id, channel: message.channel, recipientMasked: message.recipientMasked, recipient,
        subject: message.subject, text: message.bodyText, html: rendered.html,
        householdId: message.householdId, priority: message.priority, link: publicLink(),
        whatsappTemplate: { "1": message.zoneName, "2": LEVEL_COPY[message.riskLevel].label, "3": publicLink() },
      });
      await this.store.markSent(message.id, simulated || result.simulated === true ? "sent_simulated" : "sent", result.providerMessageId);
    } catch (error) {
      const code = error instanceof ProviderError ? error.code : "provider_error";
      const final = attempt.final || (error instanceof ProviderError && (!error.retryable || isPermanentProviderError(error.code)));
      await this.store.markFailure(message.id, code, final);
      if (!final) throw error;
    }
  }

  async retry(id: string) {
    const message = await this.store.requeue(id);
    if (!message) throw new ConflictException("Solo se pueden reintentar mensajes fallidos");
    // A fresh job id: BullMQ keeps the failed job for a while and would ignore the same id.
    await this.queue.enqueue([{ messageId: message.id, priority: message.priority, jobId: `${message.id}:retry:${Date.now()}` }]);
    return serializeMessage(message);
  }

  async list(filter: MessageFilter) {
    const { items, total } = await this.store.list(filter);
    return { items: items.map(serializeMessage), total, limit: filter.limit, offset: filter.offset };
  }

  async get(id: string) {
    const message = await this.store.get(id);
    if (!message) throw new NotFoundException("Mensaje no disponible");
    return { ...serializeMessage(message), html: this.rerender(message).html };
  }

  async dashboard() {
    const [stats, queue, dispatches, failed] = await Promise.all([
      this.store.stats(), this.queue.counts(), this.store.recentDispatches(10),
      this.store.list({ status: "failed", limit: 200, offset: 0 }),
    ]);
    // Why messages failed, most frequent first (trial limits, unverified recipient, daily limit...).
    const reasons = new Map<string, number>();
    for (const m of failed.items) reasons.set(m.lastError ?? "unknown", (reasons.get(m.lastError ?? "unknown") ?? 0) + 1);
    const failureReasons = [...reasons].sort((a, b) => b[1] - a[1]).map(([code, count]) =>
      ({ code, count, message: describeProviderError(code) }));
    return {
      mode: this.provider.simulated ? "simulation" : "live",
      failureReasons,
      channelModes: { sms: this.mode("sms"), whatsapp: this.mode("whatsapp"), email: this.mode("email"), push: this.mode("push") },
      queue: { backend: this.queue.backend, ...this.queue.settings, counts: queue },
      // pending = queued or being sent; the dashboard shows pending, sent and failed side by side.
      totals: {
        pending: stats.byStatus.queued + stats.byStatus.sending,
        sent: stats.byStatus.sent + stats.byStatus.sent_simulated,
        failed: stats.byStatus.failed,
        cancelled: stats.byStatus.cancelled,
      },
      ...stats,
      recentDispatches: dispatches.map(serializeDispatch),
    };
  }

  private mode(channel: MessageChannel) {
    return this.provider.simulatedFor(channel) ? "simulation" : "live";
  }

  /** Provider delivery callback (Twilio status): updates the message and the dashboard. */
  async deliveryStatus(providerMessageId: string, status: string, errorCode: string | null, source = "twilio") {
    return this.store.applyDeliveryStatus(providerMessageId, status, errorCode, source);
  }

  private rerender(message: MessageRecord): RenderedMessage {
    return renderMessage(message.channel, message.riskLevel, {
      zoneName: message.zoneName, link: publicLink(),
      sentAt: message.queuedAt, messageId: message.id, simulated: message.simulated,
    });
  }
}
