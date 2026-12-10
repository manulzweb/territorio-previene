import { Inject, Injectable } from "@nestjs/common";
import type { Pool } from "pg";
import { PG_POOL } from "../db/db.module.js";
import { ConsentService } from "../consent/consent.service.js";
import { type HouseholdRow, toCandidate } from "./audience.js";
import { RISK_LEVELS, type RiskLevel } from "./risk-copy.js";
import { type DispatchRecord, MESSAGE_STATUSES, type MessageFilter, type MessageRecord, type MessageStats,
  type MessageStatus, type MessageStore, type ZoneAudience } from "./message-store.js";
import type { MessageChannel } from "./templates/renderer.js";
import { decryptPhone } from "../phones/phone.js";

const UNDEFINED_TABLE = "42P01";
const CHANNELS: readonly MessageChannel[] = ["email", "sms", "whatsapp", "push"];

const householdsSql = (withRisk: boolean) => `
  SELECT h.household_id, h.property_id,
    COALESCE(h.data->>'masked_phone', h.data->>'telefono_enmascarado') AS masked_phone,
    fp.phone_masked AS verified_phone_masked,
    (SELECT count(*)::int FROM push_subscription ps WHERE ps.household_id=h.household_id AND ps.deleted_at IS NULL) AS push_devices,
    p.hazard_level,
    ${withRisk ? "rr.level" : "NULL::text"} AS risk_level,
    (SELECT u.email FROM family_link l JOIN "user" u ON u.id=l.user_id
      WHERE l.ingestion_id=h.ingestion_id AND l.household_id=h.household_id AND l.deleted_at IS NULL
      ORDER BY l.user_id LIMIT 1) AS email
  FROM property p
  JOIN household h ON h.ingestion_id=p.ingestion_id AND h.property_id=p.property_id AND h.deleted_at IS NULL
  LEFT JOIN family_phone fp ON fp.ingestion_id=h.ingestion_id AND fp.household_id=h.household_id AND fp.deleted_at IS NULL
  ${withRisk ? `LEFT JOIN risk_result rr ON rr.ingestion_id=p.ingestion_id AND rr.method_id=$3
    AND rr.property_id=p.property_id AND rr.deleted_at IS NULL` : ""}
  WHERE p.ingestion_id=$1 AND p.zone_id=$2 AND p.deleted_at IS NULL
  ORDER BY h.household_id`;

interface MessageRow {
  id: string; dispatch_id: string; ingestion_id: string; household_id: string; property_id: string; zone_id: string; zone_name: string;
  channel: MessageChannel; risk_level: RiskLevel; priority: number; template_id: string; template_version: string;
  subject: string | null; body_text: string; recipient_masked: string | null; status: MessageStatus; attempts: number;
  last_error: string | null; provider_message_id: string | null; simulated: boolean; queued_at: Date; updated_at: Date;
  sent_at: Date | null; failed_at: Date | null;
}

const toMessage = (r: MessageRow): MessageRecord => ({
  id: r.id, dispatchId: r.dispatch_id, ingestionId: r.ingestion_id, householdId: r.household_id,
  propertyId: r.property_id, zoneId: r.zone_id, zoneName: r.zone_name, channel: r.channel, riskLevel: r.risk_level, priority: r.priority,
  templateId: r.template_id, templateVersion: r.template_version, subject: r.subject, bodyText: r.body_text,
  recipientMasked: r.recipient_masked, status: r.status, attempts: r.attempts, lastError: r.last_error,
  providerMessageId: r.provider_message_id, simulated: r.simulated, queuedAt: r.queued_at, updatedAt: r.updated_at,
  sentAt: r.sent_at, failedAt: r.failed_at,
});

interface DispatchRow {
  id: string; ingestion_id: string; zone_id: string; zone_name: string; channels: MessageChannel[];
  notification_id: string | null; requested_by: string; simulated: boolean; households_total: number;
  messages_queued: number; skipped_without_consent: number; created_at: Date;
}

const toDispatch = (r: DispatchRow): DispatchRecord => ({
  id: r.id, ingestionId: r.ingestion_id, zoneId: r.zone_id, zoneName: r.zone_name, channels: r.channels,
  notificationId: r.notification_id, requestedBy: r.requested_by, simulated: r.simulated,
  householdsTotal: r.households_total, messagesQueued: r.messages_queued,
  skippedWithoutConsent: r.skipped_without_consent, createdAt: r.created_at,
});

@Injectable()
export class PgMessageStore implements MessageStore {
  constructor(@Inject(PG_POOL) private readonly pool: Pool, private readonly consent: ConsentService) {}

  async zoneAudience(zoneId: string, channels: readonly MessageChannel[], liveChannels: ReadonlySet<MessageChannel> = new Set()): Promise<ZoneAudience | null> {
    const { rows: [zone] } = await this.pool.query<{ ingestion_id: string; zone_name: string | null }>(`
      SELECT e.id AS ingestion_id,
        min(COALESCE(f.feature #>> '{properties,zoneName}', f.feature #>> '{properties,nombre_zona}')) AS zone_name
      FROM ingestion e JOIN zone_feature f ON f.ingestion_id=e.id AND f.zone_id=$1 AND f.deleted_at IS NULL
      WHERE e.status='published' AND e.deleted_at IS NULL GROUP BY e.id`, [zoneId]);
    if (!zone?.zone_name) return null;
    const methodId = process.env.RISK_METHOD_ID ?? "OFICIAL-1";
    let rows;
    try {
      ({ rows } = await this.pool.query(householdsSql(true), [zone.ingestion_id, zoneId, methodId]));
    } catch (error) {
      if ((error as { code?: string }).code !== UNDEFINED_TABLE) throw error;
      ({ rows } = await this.pool.query(householdsSql(false), [zone.ingestion_id, zoneId]));
    }
    const households: HouseholdRow[] = rows.map((r) => ({
      householdId: r.household_id, propertyId: r.property_id, maskedPhone: r.masked_phone, verifiedPhoneMasked: r.verified_phone_masked, email: r.email,
      riskLevel: r.risk_level, hazardLevel: r.hazard_level, pushDevices: r.push_devices,
    }));
    const pairs = households.flatMap((h) => channels.map((channel) => ({ household: h, channel })));
    const decisions = await this.consent.check(pairs.map((p) => ({ householdId: p.household.householdId, channel: p.channel })));
    return {
      ingestionId: zone.ingestion_id,
      zoneName: zone.zone_name,
      householdsTotal: households.length,
      candidates: pairs.map((p, i) => toCandidate(p.household, p.channel, decisions[i].allowed, liveChannels.has(p.channel))),
    };
  }

  async resolveRecipient(m: MessageRecord): Promise<string | null> {
    if (m.channel === "email") {
      const { rows: [row] } = await this.pool.query<{ email: string }>(`SELECT u.email FROM family_link l JOIN "user" u ON u.id=l.user_id
        WHERE l.ingestion_id=$1 AND l.household_id=$2 AND l.deleted_at IS NULL ORDER BY l.user_id LIMIT 1`, [m.ingestionId, m.householdId]);
      return row?.email ?? null;
    }
    const { rows: [row] } = await this.pool.query<{ phone_ciphertext: string }>(`SELECT phone_ciphertext FROM family_phone
      WHERE ingestion_id=$1 AND household_id=$2 AND deleted_at IS NULL`, [m.ingestionId, m.householdId]);
    return row ? decryptPhone(row.phone_ciphertext) : null;
  }

  async applyDeliveryStatus(providerMessageId: string, status: string, errorCode: string | null, source = "twilio"): Promise<boolean> {
    const delivered = status === "delivered" || status === "read";
    const failed = status === "undelivered" || status === "failed";
    const { rowCount } = await this.pool.query(`UPDATE outbound_message SET delivery_status=$2,
        delivered_at=CASE WHEN $3 THEN COALESCE(delivered_at, now()) ELSE delivered_at END,
        status=CASE WHEN $4 AND delivered_at IS NULL THEN 'failed' ELSE status END,
        last_error=CASE WHEN $4 AND delivered_at IS NULL THEN $5 ELSE last_error END,
        failed_at=CASE WHEN $4 AND delivered_at IS NULL THEN now() ELSE failed_at END, updated_at=now()
      WHERE provider_message_id=$1 AND deleted_at IS NULL
        AND (delivery_status IS NULL OR delivery_status NOT IN ('delivered','read') OR $3)`,
    [providerMessageId, status.slice(0, 32), delivered, failed, errorCode ? `${source}_${errorCode}`.slice(0, 64) : `${source}_undelivered`]);
    return (rowCount ?? 0) > 0;
  }

  async notificationZone(notificationId: string) {
    const { rows: [row] } = await this.pool.query<{ zone_id: string; status: string }>(
      "SELECT zone_id, status FROM notification WHERE id=$1 AND deleted_at IS NULL", [notificationId]);
    return row ? { zoneId: row.zone_id, status: row.status } : null;
  }

  async createDispatch(d: DispatchRecord, messages: MessageRecord[]) {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      await client.query(`INSERT INTO message_dispatch (id, ingestion_id, zone_id, zone_name, channels, notification_id,
          requested_by, simulated, households_total, messages_queued, skipped_without_consent, created_at)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
      [d.id, d.ingestionId, d.zoneId, d.zoneName, d.channels, d.notificationId, d.requestedBy, d.simulated,
        d.householdsTotal, d.messagesQueued, d.skippedWithoutConsent, d.createdAt]);
      for (const m of messages) {
        await client.query(`INSERT INTO outbound_message (id, dispatch_id, ingestion_id, household_id, property_id,
            zone_id, zone_name, channel, risk_level, priority, template_id, template_version, subject, body_text,
            recipient_masked, status, simulated, queued_at, updated_at)
          VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,'queued',$16,$17,$17)`,
        [m.id, m.dispatchId, m.ingestionId, m.householdId, m.propertyId, m.zoneId, m.zoneName, m.channel, m.riskLevel, m.priority,
          m.templateId, m.templateVersion, m.subject, m.bodyText, m.recipientMasked, m.simulated, m.queuedAt]);
      }
      await client.query(`INSERT INTO audit_log (actor_id, action, ingestion_id, details) VALUES ($1,'messages_dispatched',$2,$3)`,
        [d.requestedBy, d.ingestionId, { dispatchId: d.id, zoneId: d.zoneId, channels: d.channels,
          queued: d.messagesQueued, skippedWithoutConsent: d.skippedWithoutConsent, simulated: d.simulated }]);
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }

  async get(id: string) {
    const { rows: [row] } = await this.pool.query<MessageRow>(
      "SELECT * FROM outbound_message WHERE id=$1 AND deleted_at IS NULL", [id]);
    return row ? toMessage(row) : null;
  }

  async beginAttempt(id: string) {
    const { rows: [row] } = await this.pool.query<MessageRow>(`UPDATE outbound_message
      SET status='sending', attempts=attempts+1, updated_at=now()
      WHERE id=$1 AND deleted_at IS NULL AND status IN ('queued','sending','failed') RETURNING *`, [id]);
    return row ? toMessage(row) : null;
  }

  async consentStillValid(m: MessageRecord) {
    // Same decision the ledger exposes in POST /api/consent/check: a revocation after queuing cancels the send.
    return this.consent.canMessage(m.householdId, m.channel);
  }

  async markSent(id: string, status: "sent" | "sent_simulated", providerMessageId: string) {
    await this.pool.query(`UPDATE outbound_message SET status=$2, provider_message_id=$3, sent_at=now(),
      updated_at=now(), last_error=NULL WHERE id=$1`, [id, status, providerMessageId]);
  }

  async markFailure(id: string, code: string, final: boolean) {
    await this.pool.query(`UPDATE outbound_message SET status=$3, last_error=$2, updated_at=now(),
      failed_at=CASE WHEN $3='failed' THEN now() ELSE failed_at END WHERE id=$1`,
    [id, code.slice(0, 64), final ? "failed" : "sending"]);
  }

  async cancel(id: string, code: string) {
    await this.pool.query(`UPDATE outbound_message SET status='cancelled', last_error=$2, updated_at=now()
      WHERE id=$1 AND status NOT IN ('sent','sent_simulated')`, [id, code]);
  }

  async requeue(id: string) {
    const { rows: [row] } = await this.pool.query<MessageRow>(`UPDATE outbound_message
      SET status='queued', attempts=0, last_error=NULL, failed_at=NULL, updated_at=now(), queued_at=now()
      WHERE id=$1 AND deleted_at IS NULL AND status='failed' RETURNING *`, [id]);
    return row ? toMessage(row) : null;
  }

  async list(filter: MessageFilter) {
    const where = ["deleted_at IS NULL"];
    const params: unknown[] = [];
    if (filter.status) { params.push(filter.status); where.push(`status=$${params.length}`); }
    if (filter.channel) { params.push(filter.channel); where.push(`channel=$${params.length}`); }
    if (filter.dispatchId) { params.push(filter.dispatchId); where.push(`dispatch_id=$${params.length}`); }
    const clause = where.join(" AND ");
    const { rows: [{ total }] } = await this.pool.query<{ total: number }>(
      `SELECT count(*)::int AS total FROM outbound_message WHERE ${clause}`, params);
    const { rows } = await this.pool.query<MessageRow>(`SELECT * FROM outbound_message WHERE ${clause}
      ORDER BY priority, queued_at DESC, id LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    [...params, filter.limit, filter.offset]);
    return { items: rows.map(toMessage), total };
  }

  async stats(): Promise<MessageStats> {
    const { rows } = await this.pool.query<{ channel: MessageChannel; status: MessageStatus; level: RiskLevel; n: number }>(
      `SELECT channel, status, risk_level AS level, count(*)::int AS n FROM outbound_message
       WHERE deleted_at IS NULL GROUP BY 1,2,3`);
    const { rows: [hour] } = await this.pool.query<{ sent: number; failed: number }>(`SELECT
      count(*) FILTER (WHERE sent_at > now() - interval '1 hour')::int AS sent,
      count(*) FILTER (WHERE failed_at > now() - interval '1 hour')::int AS failed
      FROM outbound_message WHERE deleted_at IS NULL`);
    const { rows: [d] } = await this.pool.query<{ n: number }>(
      "SELECT count(*)::int AS n FROM outbound_message WHERE deleted_at IS NULL AND delivered_at IS NOT NULL");
    return { ...buildStats(rows, hour ?? { sent: 0, failed: 0 }), delivered: d?.n ?? 0 };
  }

  async recentDispatches(limit: number) {
    const { rows } = await this.pool.query<DispatchRow>(
      "SELECT * FROM message_dispatch WHERE deleted_at IS NULL ORDER BY created_at DESC LIMIT $1", [limit]);
    return rows.map(toDispatch);
  }
}

export function buildStats(
  rows: ReadonlyArray<{ channel: MessageChannel; status: MessageStatus; level: RiskLevel; n: number }>,
  lastHour: { sent: number; failed: number },
): MessageStats {
  const zero = () => Object.fromEntries(MESSAGE_STATUSES.map((s) => [s, 0])) as Record<MessageStatus, number>;
  const stats: MessageStats = {
    byStatus: zero(),
    byChannel: Object.fromEntries(CHANNELS.map((c) => [c, zero()])) as MessageStats["byChannel"],
    byLevel: Object.fromEntries(RISK_LEVELS.map((l) => [l, 0])) as Record<RiskLevel, number>,
    lastHour,
  };
  for (const r of rows) {
    stats.byStatus[r.status] += r.n;
    stats.byChannel[r.channel][r.status] += r.n;
    stats.byLevel[r.level] += r.n;
  }
  return stats;
}
