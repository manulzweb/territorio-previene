import type { RiskLevel } from "./risk-copy.js";
import type { MessageChannel } from "./templates/renderer.js";

export const MESSAGE_STORE = Symbol("MESSAGE_STORE");

export type MessageStatus = "queued" | "sending" | "sent" | "sent_simulated" | "failed" | "cancelled";
export const MESSAGE_STATUSES: readonly MessageStatus[] = ["queued", "sending", "sent", "sent_simulated", "failed", "cancelled"];

/** One household × channel the zone could reach, with its Ley 1581 consent already evaluated. */
export interface AudienceCandidate {
  householdId: string;
  propertyId: string;
  channel: MessageChannel;
  riskLevel: RiskLevel;
  eligible: boolean;
  recipientMasked: string | null;
}

export interface ZoneAudience {
  ingestionId: string;
  zoneName: string;
  householdsTotal: number;
  candidates: AudienceCandidate[];
}

export interface DispatchRecord {
  id: string;
  ingestionId: string;
  zoneId: string;
  zoneName: string;
  channels: MessageChannel[];
  notificationId: string | null;
  requestedBy: string;
  simulated: boolean;
  householdsTotal: number;
  messagesQueued: number;
  skippedWithoutConsent: number;
  createdAt: Date;
}

export interface MessageRecord {
  id: string;
  dispatchId: string;
  ingestionId: string;
  householdId: string;
  propertyId: string;
  zoneId: string;
  zoneName: string;
  channel: MessageChannel;
  riskLevel: RiskLevel;
  priority: number;
  templateId: string;
  templateVersion: string;
  subject: string | null;
  bodyText: string;
  recipientMasked: string | null;
  status: MessageStatus;
  attempts: number;
  lastError: string | null;
  providerMessageId: string | null;
  simulated: boolean;
  queuedAt: Date;
  updatedAt: Date;
  sentAt: Date | null;
  failedAt: Date | null;
}

export interface MessageFilter {
  status?: MessageStatus;
  channel?: MessageChannel;
  dispatchId?: string;
  limit: number;
  offset: number;
}

export interface MessageStats {
  byStatus: Record<MessageStatus, number>;
  byChannel: Record<MessageChannel, Record<MessageStatus, number>>;
  byLevel: Record<RiskLevel, number>;
  lastHour: { sent: number; failed: number };
  /** Messages the provider confirmed as delivered (WhatsApp/SMS status callbacks). */
  delivered?: number;
}

export interface MessageStore {
/** `liveChannels`: channels with a real sender, which only reach verified contacts. */
  zoneAudience(zoneId: string, channels: readonly MessageChannel[], liveChannels?: ReadonlySet<MessageChannel>): Promise<ZoneAudience | null>;
  /** Full contact (E.164 number or email) for a message, or null when the household has no verified one. */
  resolveRecipient(message: MessageRecord): Promise<string | null>;
  /** Delivery status reported by the provider callback. Returns false when the provider id is unknown. */
  applyDeliveryStatus(providerMessageId: string, status: string, errorCode: string | null, source?: string): Promise<boolean>;
  notificationZone(notificationId: string): Promise<{ zoneId: string; status: string } | null>;
  createDispatch(dispatch: DispatchRecord, messages: MessageRecord[]): Promise<void>;
  get(id: string): Promise<MessageRecord | null>;
  /** Moves a queued/sending/failed message to `sending` and counts the attempt. Null when it must not be sent. */
  beginAttempt(id: string): Promise<MessageRecord | null>;
  /** Re-checks consent right before sending: it may have been withdrawn after queuing. */
  consentStillValid(message: MessageRecord): Promise<boolean>;
  markSent(id: string, status: "sent" | "sent_simulated", providerMessageId: string): Promise<void>;
  markFailure(id: string, code: string, final: boolean): Promise<void>;
  cancel(id: string, code: string): Promise<void>;
  /** Failed → queued again (admin retry). Returns the row when the state allowed it. */
  requeue(id: string): Promise<MessageRecord | null>;
  list(filter: MessageFilter): Promise<{ items: MessageRecord[]; total: number }>;
  stats(): Promise<MessageStats>;
  recentDispatches(limit: number): Promise<DispatchRecord[]>;
}
