import { randomUUID } from "node:crypto";
import { ConflictException, Inject, Injectable, NotFoundException } from "@nestjs/common";
import type { Pool, PoolClient } from "pg";
import { PG_POOL } from "../db/db.module.js";
import { MessagesService } from "../messaging/messages.service.js";
import { PushService } from "../push/push.service.js";
import { type Channel, type NotificationProvider, SimulationProvider, TwilioProvider } from "./notification-provider.js";

export interface NewNotification {
  zoneId: string;
  channel: Channel;
  type: "zone_alert" | "household_message";
}

interface Audience {
  ingestion_id: string;
  zone_name: string;
  households_total: number;
  households_eligible: number;
}

interface Row extends Audience, Omit<NewNotification, "zoneId"> {
  zone_id: string;
  id: string;
  message: string;
  status: "draft" | "approved" | "sent_simulated" | "failed";
  created_at: Date;
  approved_at: Date | null;
  provenance: "notification_simulation" | "calculated";
}

function serialize(row: Row) {
  return {
    id: row.id, zoneId: row.zone_id, zoneName: row.zone_name,
    channel: row.channel, type: row.type, message: row.message, status: row.status,
    householdsTotal: row.households_total, householdsEligible: row.households_eligible,
    createdAt: row.created_at.toISOString(), approvedAt: row.approved_at?.toISOString() ?? null,
    provenance: row.provenance,
  };
}

/** `canal_contacto_preferido` is a challenge input column kept as-is in `household.data` (NAMING.md §8). */
const audienceSql = `SELECT e.id AS ingestion_id, z.zone_name, count(h.household_id)::int AS households_total,
    (count(h.household_id) FILTER (WHERE h.accepts_notifications IS TRUE AND
      COALESCE(c.accepted, lower(h.data->>'canal_contacto_preferido')=$2 AND NOT EXISTS (
        SELECT 1 FROM family_consent prior WHERE prior.ingestion_id=h.ingestion_id AND prior.household_id=h.household_id
      ), false)))::int AS households_eligible
  FROM ingestion e
  JOIN LATERAL (
    SELECT min(feature #>> '{properties,zoneName}') AS zone_name FROM zone_feature
    WHERE ingestion_id=e.id AND zone_id=$1 AND deleted_at IS NULL
  ) z ON z.zone_name IS NOT NULL
  LEFT JOIN property p ON p.ingestion_id=e.id AND p.zone_id=$1 AND p.deleted_at IS NULL
  LEFT JOIN household h ON h.ingestion_id=e.id AND h.property_id=p.property_id AND h.deleted_at IS NULL
  LEFT JOIN family_consent c ON c.ingestion_id=h.ingestion_id AND c.household_id=h.household_id
    AND c.channel=$2 AND c.deleted_at IS NULL
  WHERE e.status='published' AND e.deleted_at IS NULL GROUP BY e.id, z.zone_name`;

@Injectable()
export class NotificationsService {
  private readonly provider: NotificationProvider = process.env.APP_MODE === "production"
    && process.env.NOTIFICATION_PROVIDER === "twilio" ? new TwilioProvider(process.env) : new SimulationProvider();

  constructor(@Inject(PG_POOL) private readonly pool: Pool, private readonly messages: MessagesService,
    private readonly push: PushService) {}

  /** Push alerts are simulated until VAPID keys exist; SMS and WhatsApp follow the notification provider. */
  private simulatedFor(channel: Channel) {
    return channel === "push" ? !this.push.live : this.provider.simulated;
  }

  async list() {
    const { rows } = await this.pool.query<Row>("SELECT * FROM notification WHERE deleted_at IS NULL ORDER BY created_at DESC, id");
    return rows.map(serialize);
  }

  async create(input: NewNotification) {
    const { rows: [audience] } = await this.pool.query<Audience>(audienceSql, [input.zoneId, input.channel]);
    if (!audience) throw new NotFoundException("Zona de notificación no disponible");
    const category = input.type === "zone_alert" ? "Alerta preventiva" : "Mensaje preventivo";
    const simulated = this.simulatedFor(input.channel);
    const label = simulated ? "PRUEBA · SIMULADO" : "PRUEBA";
    const message = `${label}. ${category} para ${audience.zone_name}. Sigue las indicaciones oficiales de prevención.`;
    const { rows: [row] } = await this.pool.query<Row>(`INSERT INTO notification
      (id, ingestion_id, zone_id, zone_name, channel, type, message, households_total, households_eligible, provenance)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
    [randomUUID(), audience.ingestion_id, input.zoneId, audience.zone_name, input.channel, input.type,
      message, audience.households_total, audience.households_eligible, simulated ? "notification_simulation" : "calculated"]);
    return serialize(row);
  }

  async approve(id: string, actor: string) {
    const client = await this.pool.connect();
    let approved: Row;
    try {
      await client.query("BEGIN");
      const { rows: [draft] } = await client.query<Row>(
        "SELECT * FROM notification WHERE id=$1 AND deleted_at IS NULL FOR UPDATE", [id]);
      if (!draft) throw new NotFoundException("Notificación no disponible");
      if (draft.status !== "draft") throw new ConflictException("La notificación ya fue procesada");
      const { rows: [audience] } = await client.query<Audience>(audienceSql, [draft.zone_id, draft.channel]);
      if (!audience || audience.ingestion_id !== draft.ingestion_id || audience.households_total !== draft.households_total
        || audience.households_eligible !== draft.households_eligible
        || this.simulatedFor(draft.channel) !== (draft.provenance === "notification_simulation")) {
        throw new ConflictException("La audiencia o el modo cambió. Genera una nueva vista previa");
      }
      if (!audience.households_eligible) throw new ConflictException("No hay hogares elegibles para este canal");
      const { rows: [row] } = await client.query<Row>(
        "UPDATE notification SET status='approved', approved_at=now() WHERE id=$1 RETURNING *", [id]);
      approved = row;
      await this.audit(client, actor, "notification_approved", approved, {});
      await this.audit(client, actor, "notification_attempt", approved, { simulated: this.simulatedFor(approved.channel) });
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }

    let result = { accepted: 0, failed: 1 };
    try {
      if (approved.channel === "push") {
        // Real queue: priority by risk level, retries, expired-device cleanup and delivery status in the dashboard.
        const queued = await this.messages.dispatch({ notificationId: id, channels: ["push"] }, actor);
        result = { accepted: queued.messagesQueued, failed: 0 };
      } else {
        result = await this.provider.send(approved.channel, approved.message, approved.households_eligible);
      }
    } catch {
      // The receipt keeps only counts. Provider errors and phone numbers are never logged.
    }
    const simulated = this.simulatedFor(approved.channel);
    const status = result.failed ? "failed" : simulated ? "sent_simulated" : "approved";
    const { rows: [sent] } = await this.pool.query<Row>(`WITH completed AS (
      UPDATE notification SET status=$2 WHERE id=$1 AND deleted_at IS NULL RETURNING *
    ), auditEntry AS (
      INSERT INTO audit_log (actor_id, action, ingestion_id, details)
      SELECT $3, 'notification_result', ingestion_id, $4::jsonb FROM completed
    ) SELECT * FROM completed`, [id, status, actor, { id, ...result, simulated }]);
    return serialize(sent ?? approved);
  }

  private async audit(client: PoolClient, actor: string, action: string, row: Row, details: object) {
    await client.query("INSERT INTO audit_log (actor_id, action, ingestion_id, details) VALUES ($1,$2,$3,$4)",
      [actor, action, row.ingestion_id, { id: row.id, ...details }]);
  }
}
