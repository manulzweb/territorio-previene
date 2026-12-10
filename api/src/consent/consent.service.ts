import {
  BadRequestException, ConflictException, ForbiddenException, Inject, Injectable, NotFoundException,
} from "@nestjs/common";
import type { Pool, PoolClient } from "pg";
import { PG_POOL } from "../db/db.module.js";

export const CONSENT_CHANNELS = ["sms", "whatsapp", "email", "push"] as const;
/** Channels the census already asked about (`canal_contacto_preferido`); email always needs explicit consent. */
const IMPORTABLE_CHANNELS: readonly string[] = ["sms", "whatsapp"];
export type ConsentChannel = (typeof CONSENT_CHANNELS)[number];
/** Channels the field team can ask about in person. Push needs the family's own phone, so only the family turns it on. */
export const FIELD_CHANNELS = CONSENT_CHANNELS.filter((c) => c !== "push");
export const CONSENT_PURPOSE = "risk_notifications";
export const MAX_CHECK_ITEMS = 1000;

/**
 * Why a household can or cannot be messaged on a channel (Ley 1581 de 2012, art. 9: prior, express, informed consent).
 * - `explicit`: the household granted consent with a privacy notice version on record (family portal or field visit).
 * - `imported`: no record of its own; the published edition says it accepts notifications on this channel (SMS or
 *   WhatsApp only: email is a new channel and always needs an explicit record). Allowed
 *   unless CONSENT_STRICT=true, because it is the authorization the city collected before this system existed.
 * - `revoked`: the latest record is a refusal or revocation. Always wins.
 * - `outdated_policy`: granted under a previous notice version (blocks only with CONSENT_STRICT=true).
 * - `no_consent`: neither a record nor an imported authorization for this channel.
 * - `household_not_found`: not in the published edition (or anonymized).
 */
export type ConsentBasis = "explicit" | "imported" | "revoked" | "outdated_policy" | "no_consent" | "household_not_found";

export interface ConsentDecision {
  householdId: string;
  channel: ConsentChannel;
  allowed: boolean;
  basis: ConsentBasis;
  policyVersion: string | null;
  decidedAt: string | null;
}

export interface ConsentPolicy {
  version: string;
  purpose: string;
  text: string;
  textSha256: string;
  effectiveFrom: string;
}

export interface ConsentRecordInput {
  householdId: string;
  channel: ConsentChannel;
  accepted: boolean;
  /** Must equal the current notice version: proves the holder was shown that exact text. */
  policyVersion: string;
  visitId?: string;
}

interface LatestRow {
  household_id: string;
  found: boolean;
  accepted: boolean | null;
  policy_version: string | null;
  recorded_at: Date | null;
  imported_channel: string | null;
  imported_accepts: boolean | null;
}

export const isStrict = () => process.env.CONSENT_STRICT === "true";

/** Pure decision from the latest ledger entry and the imported data (exported for tests). */
export function decide(row: LatestRow | undefined, householdId: string, channel: ConsentChannel, currentPolicy: string | null,
  strict = isStrict()): ConsentDecision {
  const base = { householdId, channel };
  if (!row || !row.found) return { ...base, allowed: false, basis: "household_not_found", policyVersion: null, decidedAt: null };
  if (row.accepted !== null) {
    const decidedAt = row.recorded_at?.toISOString() ?? null;
    if (!row.accepted) return { ...base, allowed: false, basis: "revoked", policyVersion: row.policy_version, decidedAt };
    if (row.policy_version !== currentPolicy) {
      return { ...base, allowed: !strict, basis: "outdated_policy", policyVersion: row.policy_version, decidedAt };
    }
    return { ...base, allowed: true, basis: "explicit", policyVersion: row.policy_version, decidedAt };
  }
  if (row.imported_accepts && row.imported_channel === channel && IMPORTABLE_CHANNELS.includes(channel)) {
    return { ...base, allowed: !strict, basis: "imported", policyVersion: null, decidedAt: null };
  }
  return { ...base, allowed: false, basis: "no_consent", policyVersion: null, decidedAt: null };
}

function invalid(message: string) {
  return new BadRequestException({ code: "VALIDATION_ERROR", message });
}

export function parseChannel(v: unknown): ConsentChannel {
  if (!CONSENT_CHANNELS.includes(v as ConsentChannel)) throw invalid("channel debe ser sms, whatsapp, email o push");
  return v as ConsentChannel;
}

const HOUSEHOLD_ID = /^[A-Za-z0-9_-]{1,40}$/;

export function parseRecord(body: unknown): ConsentRecordInput {
  if (typeof body !== "object" || body === null) throw invalid("Cuerpo inválido");
  const b = body as Record<string, unknown>;
  if (typeof b.householdId !== "string" || !HOUSEHOLD_ID.test(b.householdId)) throw invalid("householdId inválido");
  if (typeof b.accepted !== "boolean") throw invalid("accepted debe ser verdadero o falso");
  if (typeof b.policyVersion !== "string" || b.policyVersion.length > 40) throw invalid("policyVersion es obligatorio");
  if (b.visitId !== undefined && (typeof b.visitId !== "string"
    || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(b.visitId))) throw invalid("visitId inválido");
  const channel = parseChannel(b.channel);
  if (channel === "push") throw invalid("Los avisos en el celular los activa la familia desde su propio celular");
  return { householdId: b.householdId, channel, accepted: b.accepted, policyVersion: b.policyVersion,
    visitId: b.visitId as string | undefined };
}

export function parseCheck(body: unknown): { items: Array<{ householdId: string; channel: ConsentChannel }> } | { zoneId: string; channel: ConsentChannel } {
  if (typeof body !== "object" || body === null) throw invalid("Cuerpo inválido");
  const b = body as Record<string, unknown>;
  if (typeof b.zoneId === "string") {
    if (!HOUSEHOLD_ID.test(b.zoneId)) throw invalid("zoneId inválido");
    return { zoneId: b.zoneId, channel: parseChannel(b.channel) };
  }
  if (!Array.isArray(b.items) || b.items.length === 0 || b.items.length > MAX_CHECK_ITEMS) {
    throw invalid(`Envíe items (1 a ${MAX_CHECK_ITEMS}) o zoneId y channel`);
  }
  return {
    items: b.items.map((i: unknown) => {
      const it = (i ?? {}) as Record<string, unknown>;
      if (typeof it.householdId !== "string" || !HOUSEHOLD_ID.test(it.householdId)) throw invalid("householdId inválido");
      return { householdId: it.householdId, channel: parseChannel(it.channel) };
    }),
  };
}

const LATEST_SQL = `
  SELECT req.household_id, h.household_id IS NOT NULL AS found,
         c.accepted, c.policy_version, c.created_at AS recorded_at,
         lower(h.data->>'canal_contacto_preferido') AS imported_channel, h.accepts_notifications AS imported_accepts
    FROM unnest($2::text[], $3::text[]) WITH ORDINALITY AS req(household_id, channel, ord)
    LEFT JOIN household h ON h.ingestion_id=$1 AND h.household_id=req.household_id AND h.deleted_at IS NULL
    LEFT JOIN LATERAL (
      SELECT accepted, policy_version, created_at FROM consent_record r
       WHERE r.ingestion_id=$1 AND r.household_id=req.household_id AND r.channel=req.channel AND r.purpose='${CONSENT_PURPOSE}'
       ORDER BY r.created_at DESC, r.id DESC LIMIT 1
    ) c ON h.household_id IS NOT NULL
   ORDER BY req.ord`;

/**
 * Ley 1581 consent: privacy notice, append-only ledger (`consent_record`) and the check the message queue must call
 * before sending anything. `family_consent` (family portal) is mirrored to the ledger by a database trigger.
 */
@Injectable()
export class ConsentService {
  constructor(@Inject(PG_POOL) private readonly pool: Pool) {}

  private async publishedIngestion(c: Pool | PoolClient = this.pool): Promise<string> {
    const { rows: [e] } = await c.query<{ id: string }>("SELECT id FROM ingestion WHERE status='published' AND deleted_at IS NULL LIMIT 1");
    if (!e) throw new ConflictException({ code: "NO_PUBLISHED_EDITION", message: "No hay una edición de datos publicada." });
    return e.id;
  }

  async currentPolicy(c: Pool | PoolClient = this.pool): Promise<ConsentPolicy> {
    const { rows: [p] } = await c.query<{ version: string; purpose: string; text_es: string; text_sha256: string; effective_from: Date }>(
      `SELECT version, purpose, text_es, text_sha256, effective_from FROM consent_policy
        WHERE deleted_at IS NULL AND effective_from <= now() AND purpose=$1 ORDER BY effective_from DESC LIMIT 1`, [CONSENT_PURPOSE]);
    if (!p) throw new NotFoundException({ code: "NOT_FOUND", message: "No hay un aviso de privacidad vigente" });
    return { version: p.version, purpose: p.purpose, text: p.text_es, textSha256: p.text_sha256, effectiveFrom: p.effective_from.toISOString() };
  }

  /**
   * Decision per household and channel, for the published edition. This is the function the message queue calls
   * right before each send (consent can be revoked between enqueue and send).
   */
  async check(items: Array<{ householdId: string; channel: ConsentChannel }>): Promise<ConsentDecision[]> {
    if (!items.length) return [];
    const ingestionId = await this.publishedIngestion();
    const policy = await this.currentPolicy().then((p) => p.version, () => null);
    const { rows } = await this.pool.query<LatestRow>(LATEST_SQL,
      [ingestionId, items.map((i) => i.householdId), items.map((i) => i.channel)]);
    return items.map((it, idx) => decide(rows[idx], it.householdId, it.channel, policy));
  }

  /** Convenience for one recipient. */
  async canMessage(householdId: string, channel: ConsentChannel): Promise<boolean> {
    const [d] = await this.check([{ householdId, channel }]);
    return d.allowed;
  }

  /** Every household of a zone with its decision, plus totals (audience of a zone alert). */
  async checkZone(zoneId: string, channel: ConsentChannel) {
    const ingestionId = await this.publishedIngestion();
    const { rows } = await this.pool.query<{ household_id: string }>(
      `SELECT h.household_id FROM household h JOIN property p ON p.ingestion_id=h.ingestion_id AND p.property_id=h.property_id
        AND p.deleted_at IS NULL WHERE h.ingestion_id=$1 AND p.zone_id=$2 AND h.deleted_at IS NULL ORDER BY h.household_id`,
      [ingestionId, zoneId]);
    const decisions = await this.check(rows.map((r) => ({ householdId: r.household_id, channel })));
    const byBasis: Partial<Record<ConsentBasis, number>> = {};
    for (const d of decisions) byBasis[d.basis] = (byBasis[d.basis] ?? 0) + 1;
    return {
      zoneId, channel, strict: isStrict(), householdsTotal: decisions.length,
      householdsAllowed: decisions.filter((d) => d.allowed).length, byBasis, decisions,
    };
  }

  /**
   * Consent captured in person by the field team (or a planner), with the notice version that was read to the holder.
   * Field users can only record households of their zone. Mirrors the result to `family_consent` so the
   * notifications audience and the family profile stay consistent.
   */
  async record(actor: { id: string; role: string }, input: ConsentRecordInput, fieldZone: string | null) {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      const policy = await this.currentPolicy(client);
      if (input.policyVersion !== policy.version) {
        throw new ConflictException({ code: "CONFLICT", message: `El aviso de privacidad vigente es ${policy.version}: muéstrelo de nuevo al hogar` });
      }
      const ingestionId = await this.publishedIngestion(client);
      const { rows: [h] } = await client.query<{ zone_id: string | null }>(
        `SELECT p.zone_id FROM household h JOIN property p ON p.ingestion_id=h.ingestion_id AND p.property_id=h.property_id
          WHERE h.ingestion_id=$1 AND h.household_id=$2 AND h.deleted_at IS NULL FOR UPDATE OF h`, [ingestionId, input.householdId]);
      if (!h) throw new NotFoundException({ code: "NOT_FOUND", message: "Hogar no encontrado en la edición vigente" });
      if (fieldZone !== null && h.zone_id !== fieldZone) {
        throw new ForbiddenException({ code: "FORBIDDEN", message: "El hogar no pertenece a su zona asignada" });
      }
      if (input.visitId) {
        const { rowCount } = await client.query(
          "SELECT 1 FROM field_visit WHERE id=$1 AND ingestion_id=$2 AND deleted_at IS NULL", [input.visitId, ingestionId]);
        if (!rowCount) throw new NotFoundException({ code: "NOT_FOUND", message: "Visita no encontrada" });
      }
      const { rows: [rec] } = await client.query<{ id: string; created_at: Date }>(
        `INSERT INTO consent_record (ingestion_id, household_id, channel, accepted, policy_version, source, captured_by, visit_id)
         VALUES ($1,$2,$3,$4,$5,'field_visit',$6,$7) RETURNING id, created_at`,
        [ingestionId, input.householdId, input.channel, input.accepted, policy.version, actor.id, input.visitId ?? null]);
      await client.query("SELECT set_config('app.consent_ledger_written','on',true)");
      // Until 008_message_queue is merged, family_consent only accepts sms/whatsapp: the ledger stays the source of truth.
      await client.query("SAVEPOINT mirror");
      try {
        await client.query(
          `INSERT INTO family_consent (ingestion_id, household_id, channel, accepted) VALUES ($1,$2,$3,$4)
           ON CONFLICT (ingestion_id, household_id, channel) DO UPDATE
           SET accepted=EXCLUDED.accepted, updated_at=now(), deleted_at=NULL, deactivated_by=NULL`,
          [ingestionId, input.householdId, input.channel, input.accepted]);
        await client.query("RELEASE SAVEPOINT mirror");
      } catch (e) {
        if ((e as { code?: string }).code !== "23514") throw e;
        await client.query("ROLLBACK TO SAVEPOINT mirror");
      }
      await client.query(
        `UPDATE household h SET accepts_notifications=EXISTS (SELECT 1 FROM family_consent c WHERE c.ingestion_id=h.ingestion_id
           AND c.household_id=h.household_id AND c.accepted AND c.deleted_at IS NULL)
          WHERE h.ingestion_id=$1 AND h.household_id=$2`, [ingestionId, input.householdId]);
      await client.query("COMMIT");
      return { id: Number(rec.id), householdId: input.householdId, channel: input.channel, accepted: input.accepted,
        policyVersion: policy.version, source: "field_visit" as const, recordedAt: rec.created_at.toISOString() };
    } catch (e) {
      await client.query("ROLLBACK").catch(() => undefined);
      throw e;
    } finally {
      client.release();
    }
  }

  /**
   * Households of a property with their current decision per channel, so the field team can ask each one.
   * Only pseudonymous household ids: no names or contacts. Field users only for their zone.
   */
  async propertyHouseholds(propertyId: string, fieldZone: string | null) {
    const ingestionId = await this.publishedIngestion();
    const { rows } = await this.pool.query<{ household_id: string; zone_id: string | null; people_count: number | null }>(
      `SELECT h.household_id, p.zone_id, h.people_count FROM property p
         JOIN household h ON h.ingestion_id=p.ingestion_id AND h.property_id=p.property_id AND h.deleted_at IS NULL
        WHERE p.ingestion_id=$1 AND p.property_id=$2 AND p.deleted_at IS NULL ORDER BY h.household_id`, [ingestionId, propertyId]);
    if (fieldZone !== null && rows.some((r) => r.zone_id !== fieldZone)) {
      throw new ForbiddenException({ code: "FORBIDDEN", message: "El inmueble no pertenece a su zona asignada" });
    }
    const decisions = await this.check(rows.flatMap((r) => FIELD_CHANNELS.map((channel) => ({ householdId: r.household_id, channel }))));
    return rows.map((r) => ({
      householdId: r.household_id, people: r.people_count,
      current: decisions.filter((d) => d.householdId === r.household_id),
    }));
  }

  /** Full consent history of a household (proof of consent, Decreto 1377 art. 8). */
  async history(householdId: string) {
    const ingestionId = await this.publishedIngestion();
    const { rows } = await this.pool.query<{ id: string; channel: ConsentChannel; accepted: boolean; policy_version: string | null;
      source: string; captured_by: string | null; visit_id: string | null; created_at: Date }>(
      `SELECT id, channel, accepted, policy_version, source, captured_by, visit_id, created_at FROM consent_record
        WHERE ingestion_id=$1 AND household_id=$2 ORDER BY created_at DESC, id DESC`, [ingestionId, householdId]);
    const decisions = await this.check(CONSENT_CHANNELS.map((channel) => ({ householdId, channel })));
    if (decisions[0].basis === "household_not_found") throw new NotFoundException({ code: "NOT_FOUND", message: "Hogar no encontrado" });
    return {
      householdId, current: decisions,
      records: rows.map((r) => ({ id: Number(r.id), channel: r.channel, accepted: r.accepted, policyVersion: r.policy_version,
        source: r.source, capturedBy: r.captured_by, visitId: r.visit_id, recordedAt: r.created_at.toISOString() })),
    };
  }
}
