import { Inject, Injectable } from "@nestjs/common";
import type { Pool } from "pg";
import { PG_POOL } from "../db/db.module.js";
import type { HouseholdRef, NewVerification, PhoneRecord, PhoneStore, VerificationRecord } from "./phone.store.js";

@Injectable()
export class PgPhoneStore implements PhoneStore {
  constructor(@Inject(PG_POOL) private readonly pool: Pool) {}

  async householdOf(userId: string): Promise<HouseholdRef | null> {
    const { rows: [r] } = await this.pool.query<{ ingestion_id: string; household_id: string }>(
      `SELECT h.ingestion_id, h.household_id FROM family_link v
        JOIN household h ON h.ingestion_id=v.ingestion_id AND h.household_id=v.household_id AND h.deleted_at IS NULL
        JOIN ingestion e ON e.id=h.ingestion_id AND e.status='published' AND e.deleted_at IS NULL
        WHERE v.user_id=$1 AND v.deleted_at IS NULL LIMIT 1`, [userId]);
    return r ? { ingestionId: r.ingestion_id, householdId: r.household_id } : null;
  }

  async getPhone(h: HouseholdRef): Promise<PhoneRecord | null> {
    const { rows: [r] } = await this.pool.query<{ phone_masked: string; verified_at: Date }>(
      `SELECT phone_masked, verified_at FROM family_phone WHERE ingestion_id=$1 AND household_id=$2 AND deleted_at IS NULL`,
      [h.ingestionId, h.householdId]);
    return r ? { masked: r.phone_masked, verifiedAt: r.verified_at } : null;
  }

  async countRequests(h: HouseholdRef, phoneHash: string, since: Date) {
    const { rows: [r] } = await this.pool.query<{ household: number; phone: number; last_at: Date | null }>(
      `SELECT count(*) FILTER (WHERE ingestion_id=$1 AND household_id=$2)::int AS household,
        count(*) FILTER (WHERE phone_hash=$3)::int AS phone,
        max(created_at) FILTER (WHERE ingestion_id=$1 AND household_id=$2) AS last_at
        FROM phone_verification WHERE created_at >= $4 AND ((ingestion_id=$1 AND household_id=$2) OR phone_hash=$3)`,
      [h.ingestionId, h.householdId, phoneHash, since]);
    return { household: r?.household ?? 0, phone: r?.phone ?? 0, lastAt: r?.last_at ?? null };
  }

  async createVerification(v: NewVerification) {
    await this.pool.query(`INSERT INTO phone_verification (id, ingestion_id, household_id, phone_ciphertext, phone_hash,
        phone_masked, code_hash, provider, expires_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
    [v.id, v.household.ingestionId, v.household.householdId, v.phoneCiphertext, v.phoneHash, v.phoneMasked, v.codeHash,
      v.provider, v.expiresAt]);
  }

  async openVerification(h: HouseholdRef): Promise<VerificationRecord | null> {
    const { rows: [r] } = await this.pool.query(
      `SELECT id, phone_ciphertext, phone_masked, code_hash, provider, attempts, expires_at FROM phone_verification
        WHERE ingestion_id=$1 AND household_id=$2 AND consumed_at IS NULL AND expires_at > now()
        ORDER BY created_at DESC LIMIT 1`, [h.ingestionId, h.householdId]);
    return r ? { id: r.id, phoneCiphertext: r.phone_ciphertext, phoneMasked: r.phone_masked, codeHash: r.code_hash,
      provider: r.provider, attempts: r.attempts, expiresAt: r.expires_at } : null;
  }

  async addAttempt(id: string) {
    const { rows: [r] } = await this.pool.query<{ attempts: number }>(
      "UPDATE phone_verification SET attempts=attempts+1 WHERE id=$1 RETURNING attempts", [id]);
    return r?.attempts ?? 0;
  }

  async consume(id: string) {
    await this.pool.query("UPDATE phone_verification SET consumed_at=now() WHERE id=$1", [id]);
  }

  async savePhone(h: HouseholdRef, ciphertext: string, hash: string, masked: string) {
    await this.pool.query(`INSERT INTO family_phone (ingestion_id, household_id, phone_ciphertext, phone_hash, phone_masked, verified_at)
      VALUES ($1,$2,$3,$4,$5,now()) ON CONFLICT (ingestion_id, household_id) DO UPDATE
      SET phone_ciphertext=EXCLUDED.phone_ciphertext, phone_hash=EXCLUDED.phone_hash, phone_masked=EXCLUDED.phone_masked,
        verified_at=now(), updated_at=now(), deleted_at=NULL`, [h.ingestionId, h.householdId, ciphertext, hash, masked]);
  }

  async removePhone(h: HouseholdRef) {
    await this.pool.query(`UPDATE family_phone SET deleted_at=now(), updated_at=now()
      WHERE ingestion_id=$1 AND household_id=$2 AND deleted_at IS NULL`, [h.ingestionId, h.householdId]);
    // Pending codes for the removed number are void too.
    await this.pool.query(`UPDATE phone_verification SET consumed_at=now()
      WHERE ingestion_id=$1 AND household_id=$2 AND consumed_at IS NULL`, [h.ingestionId, h.householdId]);
  }
}
