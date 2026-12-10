import { Inject, Injectable } from "@nestjs/common";
import type { Pool, PoolClient } from "pg";
import { PG_POOL } from "../db/db.module.js";
import { type FamilyHousehold, MAX_DEVICES_PER_HOUSEHOLD, type PushDevice, type PushStore } from "./push.store.js";
import type { PushSubscriptionInput } from "./subscription.js";

interface DeviceRow {
  id: string; household_id: string; endpoint: string; p256dh: string | null; auth: string | null;
  device_label: string; simulated: boolean;
}

const toDevice = (r: DeviceRow): PushDevice => ({
  id: r.id, householdId: r.household_id, endpoint: r.endpoint, p256dh: r.p256dh, auth: r.auth,
  deviceLabel: r.device_label, simulated: r.simulated,
});

/** Push consent lives in `family_consent` like the other channels; a trigger mirrors it to the Ley 1581 ledger. */
async function setConsent(client: PoolClient, h: FamilyHousehold, accepted: boolean) {
  await client.query(`INSERT INTO family_consent (ingestion_id, household_id, channel, accepted)
    VALUES ($1,$2,'push',$3) ON CONFLICT (ingestion_id, household_id, channel) DO UPDATE
    SET accepted=EXCLUDED.accepted, updated_at=now(), deleted_at=NULL, deactivated_by=NULL
    WHERE family_consent.accepted IS DISTINCT FROM EXCLUDED.accepted OR family_consent.deleted_at IS NOT NULL`,
  [h.ingestionId, h.householdId, accepted]);
  await client.query(`UPDATE household h SET accepts_notifications=EXISTS (
    SELECT 1 FROM family_consent c WHERE c.ingestion_id=h.ingestion_id AND c.household_id=h.household_id
      AND c.accepted IS TRUE AND c.deleted_at IS NULL)
    WHERE h.ingestion_id=$1 AND h.household_id=$2`, [h.ingestionId, h.householdId]);
}

const countActive = async (client: Pool | PoolClient, householdId: string) =>
  (await client.query<{ n: number }>(
    "SELECT count(*)::int AS n FROM push_subscription WHERE household_id=$1 AND deleted_at IS NULL", [householdId])).rows[0].n;

@Injectable()
export class PgPushStore implements PushStore {
  constructor(@Inject(PG_POOL) private readonly pool: Pool) {}

  async householdOf(userId: string) {
    const { rows: [row] } = await this.pool.query<{ ingestion_id: string; household_id: string }>(
      `SELECT h.ingestion_id, h.household_id FROM family_link v
         JOIN household h ON h.ingestion_id=v.ingestion_id AND h.household_id=v.household_id AND h.deleted_at IS NULL
         JOIN ingestion e ON e.id=h.ingestion_id AND e.status='published' AND e.deleted_at IS NULL
        WHERE v.user_id=$1 AND v.deleted_at IS NULL`, [userId]);
    return row ? { ingestionId: row.ingestion_id, householdId: row.household_id } : null;
  }

  async devices(householdId: string) {
    const { rows } = await this.pool.query<DeviceRow>(
      `SELECT id, household_id, endpoint, p256dh, auth, device_label, simulated FROM push_subscription
        WHERE household_id=$1 AND deleted_at IS NULL ORDER BY created_at`, [householdId]);
    return rows.map(toDevice);
  }

  private async transaction<T>(work: (client: PoolClient) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      const result = await work(client);
      await client.query("COMMIT");
      return result;
    } catch (error) {
      await client.query("ROLLBACK").catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  }

  async subscribe(h: FamilyHousehold, userId: string, input: PushSubscriptionInput, label: string) {
    return this.transaction(async (client) => {
      // One household at a time: keeps the device limit exact when two phones subscribe together.
      await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1,1))", [h.householdId]);
      // The same browser can move between family accounts: its endpoint then belongs to the latest one.
      await client.query(`UPDATE push_subscription SET deleted_at=now(), deactivated_reason='replaced'
        WHERE endpoint=$1 AND deleted_at IS NULL`, [input.endpoint]);
      if (await countActive(client, h.householdId) >= MAX_DEVICES_PER_HOUSEHOLD) {
        // Oldest device makes room: the newest phone is the one the family is using now.
        await client.query(`UPDATE push_subscription SET deleted_at=now(), deactivated_reason='replaced'
          WHERE id=(SELECT id FROM push_subscription WHERE household_id=$1 AND deleted_at IS NULL ORDER BY created_at LIMIT 1)`,
        [h.householdId]);
      }
      await client.query(`INSERT INTO push_subscription (ingestion_id, household_id, user_id, endpoint, p256dh, auth, device_label, simulated)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [h.ingestionId, h.householdId, userId, input.endpoint, input.p256dh, input.auth, label, input.simulated]);
      await setConsent(client, h, true);
      return { devices: await countActive(client, h.householdId) };
    });
  }

  async unsubscribe(h: FamilyHousehold, endpoint: string | null) {
    return this.transaction(async (client) => {
      await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1,1))", [h.householdId]);
      await client.query(`UPDATE push_subscription SET deleted_at=now(), deactivated_reason='user_unsubscribed'
        WHERE household_id=$1 AND deleted_at IS NULL AND ($2::text IS NULL OR endpoint=$2)`, [h.householdId, endpoint]);
      const devices = await countActive(client, h.householdId);
      if (devices === 0) await setConsent(client, h, false);
      return { devices };
    });
  }

  async markDelivered(id: string) {
    await this.pool.query("UPDATE push_subscription SET last_success_at=now(), last_error=NULL WHERE id=$1", [id]);
  }

  async expire(id: string, reason: string) {
    await this.transaction(async (client) => {
      const { rows: [row] } = await client.query<{ ingestion_id: string; household_id: string }>(
        `UPDATE push_subscription SET deleted_at=now(), deactivated_reason=$2, last_error=$2
          WHERE id=$1 AND deleted_at IS NULL RETURNING ingestion_id, household_id`, [id, reason.slice(0, 64)]);
      if (row && await countActive(client, row.household_id) === 0) {
        await setConsent(client, { ingestionId: row.ingestion_id, householdId: row.household_id }, false);
      }
    });
  }

  async markError(id: string, code: string) {
    await this.pool.query("UPDATE push_subscription SET last_error=$2 WHERE id=$1", [id, code.slice(0, 64)]);
  }

  async consented(h: FamilyHousehold) {
    const { rows: [row] } = await this.pool.query<{ accepted: boolean }>(
      `SELECT accepted FROM family_consent WHERE ingestion_id=$1 AND household_id=$2 AND channel='push' AND deleted_at IS NULL`,
      [h.ingestionId, h.householdId]);
    return row?.accepted === true;
  }
}
