import type { RiskLevel } from '@/lib/api/types';

/**
 * Shapes of the messaging endpoints (feature/message-queue). The contract declares these responses as
 * plain `object`, so they are typed here from the API's serializers until the schemas are added to openapi.yaml.
 */
export type MessageChannel = 'email' | 'sms' | 'whatsapp' | 'push';
export type MessageStatus = 'queued' | 'sending' | 'sent' | 'sent_simulated' | 'failed' | 'cancelled';

export interface OutboundMessage {
  id: string;
  dispatchId: string;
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
  /** Plain-Spanish reason for known provider errors (trial limits, unverified recipient...). */
  lastErrorMessage?: string | null;
  simulated: boolean;
  queuedAt: string;
  updatedAt: string;
  sentAt: string | null;
  failedAt: string | null;
  html?: string | null;
}

export interface MessagePage {
  items: OutboundMessage[];
  total: number;
  limit: number;
  offset: number;
}

export interface Dispatch {
  id: string;
  zoneId: string;
  zoneName: string;
  channels: MessageChannel[];
  notificationId: string | null;
  simulated: boolean;
  householdsTotal: number;
  messagesQueued: number;
  skippedWithoutConsent: number;
  createdAt: string;
}

export interface MessagesDashboard {
  mode: 'simulation' | 'live';
  queue: {
    backend: 'bullmq' | 'memory';
    attempts: number;
    backoffMs: number;
    ratePerMinute: number;
    concurrency: number;
    counts: Record<'waiting' | 'prioritized' | 'active' | 'delayed' | 'completed' | 'failed', number>;
  };
  totals: { pending: number; sent: number; failed: number; cancelled: number };
  byStatus: Record<MessageStatus, number>;
  byChannel: Record<MessageChannel, Record<MessageStatus, number>>;
  byLevel: Record<RiskLevel, number>;
  lastHour: { sent: number; failed: number };
  delivered?: number;
  /** Why messages failed, most frequent first. */
  failureReasons?: { code: string; count: number; message: string | null }[];
  channelModes?: Record<MessageChannel, 'simulation' | 'live'>;
  recentDispatches: Dispatch[];
}

export interface TemplatePreview {
  version: string;
  templateId: string;
  channel: MessageChannel;
  level: RiskLevel;
  subject: string | null;
  text: string;
  html: string | null;
  segments: number | null;
}

export const CHANNEL_LABEL: Record<MessageChannel, string> = {
  email: 'Correo',
  sms: 'SMS',
  whatsapp: 'WhatsApp',
  push: 'Aviso en este celular',
};
export const STATUS_LABEL: Record<MessageStatus, string> = {
  queued: 'En cola',
  sending: 'Enviando',
  sent: 'Enviado',
  sent_simulated: 'Enviado (simulado)',
  failed: 'Fallido',
  cancelled: 'Cancelado',
};
