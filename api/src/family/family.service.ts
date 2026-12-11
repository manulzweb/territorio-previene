import type { RiskLevel } from "../plan/types.js";
import { randomUUID } from "node:crypto";
import { BadRequestException, ConflictException, ForbiddenException, GoneException, Inject, Injectable, NotFoundException, ServiceUnavailableException } from "@nestjs/common";
import type { Pool, PoolClient } from "pg";
import { PG_POOL } from "../db/db.module.js";
import QRCode from "qrcode";
import { auth } from "../auth/auth.js";
import { createInvitationToken, hashInvitation } from "./invitation.js";

export type InvitationStatus = "active" | "used" | "expired" | "revoked";
interface Issued { id: string; token: string; householdId: string; propertyId: string; neighborhood: string | null;
  approxAddress: string | null; expiresAt: Date }
export const MAX_BATCH = 100;
/** used wins over revoked (a consumed link stays "used" if the household was later anonymized). */
const STATUS_SQL = `(CASE WHEN x.remaining_uses=0 THEN 'used' WHEN x.revoked_at IS NOT NULL OR x.deleted_at IS NOT NULL THEN 'revoked'
  WHEN x.expires_at<=now() THEN 'expired' ELSE 'active' END)`;

type Channel = "sms" | "whatsapp" | "email" | "push";
type HazardType = "flood" | "landslide" | "wildfire";
interface HouseholdKey { ingestion_id: string; household_id: string }
interface ProfileRow {
  level: RiskLevel;
  neighborhood: string;
  zone_name: string;
  hazard_type: HazardType;
  accepts_notifications: boolean;
  updated_at: Date;
  consents: Array<{ channel: Channel; accepted: boolean }>;
}

// Family-facing copy in Spanish, always addressed as "usted".
const recommendations: Record<HazardType, string> = {
  flood: "Aléjese de los arroyos y no cruce calles inundadas.",
  landslide: "Si ve grietas nuevas o el suelo se mueve, aléjese de la ladera y avise a emergencias.",
  wildfire: "Si hay fuego o humo cerca, aléjese de la vegetación y siga las instrucciones de emergencia.",
};
const EVACUATION_ROUTE = "Identifique la ruta de evacuación y el punto de encuentro de su barrio.";
const URGENT_STEPS = [
  "Tenga listo un morral con documentos, agua, linterna, radio y medicamentos.",
  "En una emergencia llame a la línea 123.",
];

/** What a household should do, by hazard and by level (high and critical add preparation steps). */
export function whatToDoFor(hazard: HazardType, level: string): string[] {
  const steps = [EVACUATION_ROUTE, recommendations[hazard]];
  return level === "high" || level === "critical" ? [...steps, ...URGENT_STEPS] : steps;
}

@Injectable()
export class FamilyService {
  constructor(@Inject(PG_POOL) private readonly pool: Pool) {}

  /** Issues a new invitation for one household. Any invitation still active for it is revoked (regenerate). */
  async issueInvitation(householdId: string, actor: string) {
    const issued = await this.inTransaction((client) => this.issueIn(client, householdId, actor));
    if (!issued) throw new NotFoundException("Hogar no disponible");
    return this.toCard(issued);
  }

  /** Issues invitations for several households of one zone (printable batch). At most `MAX_BATCH` per call. */
  async issueZoneBatch(zoneId: string, householdIds: string[], actor: string) {
    const unique = [...new Set(householdIds)];
    if (unique.length === 0 || unique.length > MAX_BATCH) {
      throw new BadRequestException({ code: "VALIDATION_ERROR", message: `Indica entre 1 y ${MAX_BATCH} hogares` });
    }
    const issued = await this.inTransaction(async (client) => {
      const { rows } = await client.query<{ household_id: string }>(`SELECT h.household_id FROM household h
        JOIN ingestion e ON e.id=h.ingestion_id AND e.status='published' AND e.deleted_at IS NULL
        JOIN property p ON p.ingestion_id=h.ingestion_id AND p.property_id=h.property_id AND p.deleted_at IS NULL
        WHERE p.zone_id=$1 AND h.deleted_at IS NULL AND h.household_id = ANY($2::text[])`, [zoneId, unique]);
      if (rows.length !== unique.length) {
        throw new BadRequestException({ code: "VALIDATION_ERROR", message: "Algún hogar no pertenece a la zona indicada" });
      }
      const cards: Issued[] = [];
      for (const id of unique) {
        const one = await this.issueIn(client, id, actor);
        if (one) cards.push(one);
      }
      return cards;
    });
    return { zoneId, cards: await Promise.all(issued.map((i) => this.toCard(i))) };
  }

  /** Households of a zone with the state of their latest invitation. Never returns names or contacts. */
  async zoneInvitations(zoneId: string) {
    const { rows } = await this.pool.query<{
      household_id: string; property_id: string; neighborhood: string | null; approx_address: string | null;
      invitation_id: string | null; status: InvitationStatus | null; expires_at: Date | null; used_at: Date | null; created_at: Date | null;
    }>(`SELECT h.household_id, h.property_id, p.neighborhood, p.data->>'direccion_aprox' AS approx_address,
          i.id AS invitation_id, i.status, i.expires_at, i.used_at, i.created_at
        FROM household h
        JOIN ingestion e ON e.id=h.ingestion_id AND e.status='published' AND e.deleted_at IS NULL
        JOIN property p ON p.ingestion_id=h.ingestion_id AND p.property_id=h.property_id AND p.deleted_at IS NULL
        LEFT JOIN LATERAL (SELECT x.id, x.expires_at, x.used_at, x.created_at, ${STATUS_SQL} AS status
          FROM family_invitation x WHERE x.ingestion_id=h.ingestion_id AND x.household_id=h.household_id
          ORDER BY x.created_at DESC LIMIT 1) i ON true
        WHERE p.zone_id=$1 AND h.deleted_at IS NULL ORDER BY h.household_id LIMIT 2000`, [zoneId]);
    const items = rows.map((r) => ({
      householdId: r.household_id, propertyId: r.property_id, neighborhood: r.neighborhood, approxAddress: r.approx_address,
      invitation: r.invitation_id ? {
        id: r.invitation_id, status: r.status as InvitationStatus, createdAt: r.created_at!.toISOString(),
        expiresAt: r.expires_at!.toISOString(), usedAt: r.used_at?.toISOString() ?? null,
      } : null,
    }));
    const summary = { none: 0, active: 0, used: 0, expired: 0, revoked: 0 } as Record<InvitationStatus | "none", number>;
    for (const item of items) summary[item.invitation?.status ?? "none"] += 1;
    return { zoneId, summary, items };
  }

  /** Invitation history of one household (newest first). The token is never stored, so it is never listed. */
  async householdInvitations(householdId: string) {
    const { rows } = await this.pool.query<{ id: string; status: InvitationStatus; created_at: Date; expires_at: Date;
      used_at: Date | null; revoked_at: Date | null; created_by: string }>(
    `SELECT x.id, ${STATUS_SQL} AS status, x.created_at, x.expires_at, x.used_at, x.revoked_at, x.created_by
       FROM family_invitation x JOIN ingestion e ON e.id=x.ingestion_id AND e.status='published' AND e.deleted_at IS NULL
      WHERE x.household_id=$1 ORDER BY x.created_at DESC LIMIT 50`, [householdId]);
    return rows.map((r) => ({
      id: r.id, status: r.status, createdAt: r.created_at.toISOString(), expiresAt: r.expires_at.toISOString(),
      usedAt: r.used_at?.toISOString() ?? null, revokedAt: r.revoked_at?.toISOString() ?? null, createdBy: r.created_by,
    }));
  }

  async revokeInvitation(invitationId: string, actor: string) {
    const { rows: [row] } = await this.pool.query<{ household_id: string }>(`UPDATE family_invitation
      SET deleted_at=now(), revoked_at=now(), deactivated_by=$2
      WHERE id=$1 AND deleted_at IS NULL AND remaining_uses>0 AND expires_at>now() RETURNING household_id`, [invitationId, actor]);
    if (!row) throw new NotFoundException({ code: "NOT_FOUND", message: "La invitación no está vigente" });
    return { id: invitationId, status: "revoked" as const };
  }

  /** Anonymous pre-check for the QR landing: whether the link still works, with no personal data. */
  async tokenStatus(token: string) {
    const hash = hashInvitation(token);
    if (!hash) return { valid: false as const };
    const { rows: [row] } = await this.pool.query<{ neighborhood: string | null; expires_at: Date }>(
      `SELECT p.neighborhood, i.expires_at FROM family_invitation i
         JOIN household h ON h.ingestion_id=i.ingestion_id AND h.household_id=i.household_id AND h.deleted_at IS NULL
         JOIN ingestion e ON e.id=i.ingestion_id AND e.status='published' AND e.deleted_at IS NULL
         LEFT JOIN property p ON p.ingestion_id=h.ingestion_id AND p.property_id=h.property_id AND p.deleted_at IS NULL
        WHERE i.token_hash=$1 AND i.deleted_at IS NULL AND i.expires_at>now() AND i.remaining_uses>0`, [hash]);
    return row ? { valid: true as const, neighborhood: row.neighborhood, expiresAt: row.expires_at.toISOString() } : { valid: false as const };
  }

  private async issueIn(client: PoolClient, householdId: string, actor: string): Promise<Issued | null> {
    const { rows: [household] } = await client.query<{ ingestion_id: string; neighborhood: string | null; property_id: string;
      approx_address: string | null }>(`SELECT h.ingestion_id, h.property_id, p.neighborhood, p.data->>'direccion_aprox' AS approx_address
        FROM household h JOIN ingestion e ON e.id=h.ingestion_id AND e.status='published' AND e.deleted_at IS NULL
        LEFT JOIN property p ON p.ingestion_id=h.ingestion_id AND p.property_id=h.property_id AND p.deleted_at IS NULL
        WHERE h.household_id=$1 AND h.deleted_at IS NULL FOR UPDATE OF h`, [householdId]);
    if (!household) return null;
    await client.query(`UPDATE family_invitation SET deleted_at=now(), revoked_at=now(), deactivated_by=$3
      WHERE ingestion_id=$1 AND household_id=$2 AND deleted_at IS NULL AND remaining_uses>0`, [household.ingestion_id, householdId, actor]);
    const token = createInvitationToken();
    const { rows: [record] } = await client.query<{ id: string; expires_at: Date }>(`INSERT INTO family_invitation
      (token_hash, ingestion_id, household_id, created_by) VALUES ($1,$2,$3,$4) RETURNING id, expires_at`,
    [hashInvitation(token), household.ingestion_id, householdId, actor]);
    return { id: record.id, token, householdId, propertyId: household.property_id, neighborhood: household.neighborhood,
      approxAddress: household.approx_address, expiresAt: record.expires_at };
  }

  /** The QR only carries the URL with the one-time token in the fragment (never sent to servers or logs). */
  private async toCard(i: Issued) {
    const frontendOrigin = (process.env.TRUSTED_ORIGINS ?? "http://localhost:5173").split(",")[0].trim();
    const url = new URL(`/family/invitation#invitation=${i.token}`, frontendOrigin).toString();
    const qrSvg = await QRCode.toString(url, { type: "svg", margin: 1, errorCorrectionLevel: "M" });
    return { id: i.id, householdId: i.householdId, propertyId: i.propertyId, neighborhood: i.neighborhood,
      approxAddress: i.approxAddress, url, qrSvg, expiresAt: i.expiresAt.toISOString() };
  }

  async signup(token: string, email: string, password: string, name: string) {
    const hash = hashInvitation(token);
    if (!hash) throw new GoneException("Enlace de familia inválido o agotado");
    const { password: credentials } = await auth.$context;
    const passwordHash = await credentials.hash(password);
    const id = randomUUID();
    return this.inTransaction(async (client) => {
      // The account and the single-use link must commit together, including on duplicate email.
      const household = await this.consumeInvitation(client, hash);
      const { rowCount } = await client.query(`
        INSERT INTO "user" (id, email, name, role, "emailVerified", "createdAt", "updatedAt")
        VALUES ($1,$2,$3,'family',false,now(),now()) ON CONFLICT (email) DO NOTHING
      `, [id, email, name]);
      if (!rowCount) throw new ConflictException("No se pudo registrar la cuenta con ese correo");
      await client.query(`
        INSERT INTO account (id, "accountId", "providerId", "userId", password, "createdAt", "updatedAt")
        VALUES ($1,$2,'credential',$2,$3,now(),now())
      `, [randomUUID(), id, passwordHash]);
      await this.linkFamily(client, id, household);
      return { id, email, role: "family" as const, zoneId: null };
    });
  }

  async revokeInvitations(householdId: string, actor: string) {
    await this.pool.query(`UPDATE family_invitation i SET deleted_at=now(), deactivated_by=$2
      FROM ingestion e WHERE e.id=i.ingestion_id AND e.status='published' AND e.deleted_at IS NULL
        AND i.household_id=$1 AND i.deleted_at IS NULL`, [householdId, actor]);
  }

  async anonymizeHousehold(household: HouseholdKey, actor: string) {
    await this.inTransaction(async (client) => {
      const params = [household.ingestion_id, household.household_id, actor];
      // Ley 1581 deletion request: the record is anonymized and soft-deleted, never physically removed.
      await client.query(`UPDATE household SET data='{}'::jsonb, accepts_notifications=false,
        people_count=NULL, property_id=$3, deleted_at=now()
        WHERE ingestion_id=$1 AND household_id=$2 AND deleted_at IS NULL`,
      [household.ingestion_id, household.household_id, `anonymized-${randomUUID()}`]);
      await client.query(`UPDATE family_invitation SET deleted_at=now(), deactivated_by=$3
        WHERE ingestion_id=$1 AND household_id=$2 AND deleted_at IS NULL`, params);
      await client.query(`UPDATE family_link SET deleted_at=now(), deactivated_by=$3
        WHERE ingestion_id=$1 AND household_id=$2 AND deleted_at IS NULL`, params);
      // The verified mobile number goes with the household (Ley 1581 deletion request).
      await client.query(`UPDATE family_phone SET deleted_at=now(), updated_at=now()
        WHERE ingestion_id=$1 AND household_id=$2 AND deleted_at IS NULL`, [household.ingestion_id, household.household_id]);
      await client.query(`UPDATE family_consent SET accepted=false, updated_at=now(), deleted_at=now(), deactivated_by=$3
        WHERE ingestion_id=$1 AND household_id=$2 AND deleted_at IS NULL`, params);
      // The push endpoints are capability URLs: they stop working the moment the household asks to be forgotten.
      await client.query(`UPDATE push_subscription SET deleted_at=now(), deactivated_reason='household_anonymized',
        endpoint='anonymized:'||id::text, p256dh=NULL, auth=NULL
        WHERE ingestion_id=$1 AND household_id=$2 AND deleted_at IS NULL`, params.slice(0, 2));
    });
  }

  async getProfile(user: string, token?: string, consent?: { channel: Channel; accepted: boolean }) {
    return this.inTransaction(async (client) => {
      const household = await this.linkedHousehold(client, user, token);
      const params = [household.ingestion_id, household.household_id];
      if (consent) {
        await client.query(`INSERT INTO family_consent (ingestion_id,household_id,channel,accepted)
          SELECT h.ingestion_id,h.household_id,lower(h.data->>'canal_contacto_preferido'),h.accepts_notifications IS TRUE
          FROM household h WHERE h.ingestion_id=$1 AND h.household_id=$2
            AND lower(h.data->>'canal_contacto_preferido') IN ('sms','whatsapp') AND NOT EXISTS (
              SELECT 1 FROM family_consent c WHERE c.ingestion_id=h.ingestion_id AND c.household_id=h.household_id)
          ON CONFLICT DO NOTHING`, params);
        await client.query(`INSERT INTO family_consent (ingestion_id, household_id, channel, accepted)
          VALUES ($1,$2,$3,$4) ON CONFLICT (ingestion_id,household_id,channel) DO UPDATE
          SET accepted=EXCLUDED.accepted, updated_at=now(), deleted_at=NULL, deactivated_by=NULL`,
        [...params, consent.channel, consent.accepted]);
        await client.query(`UPDATE household h SET accepts_notifications=EXISTS (
          SELECT 1 FROM family_consent c WHERE c.ingestion_id=h.ingestion_id AND c.household_id=h.household_id
            AND c.accepted IS TRUE AND c.deleted_at IS NULL)
          WHERE h.ingestion_id=$1 AND h.household_id=$2`, params);
      }

      const { rows: [profile] } = await client.query<ProfileRow>(`SELECT r.level, COALESCE(p.neighborhood, '') AS neighborhood,
        p.hazard_type, COALESCE(z.zone_name, p.zone_id, '') AS zone_name,
        h.accepts_notifications IS TRUE AS accepts_notifications, COALESCE(c.updated_at, e.published_at, e.created_at) AS updated_at,
        COALESCE(c.consents, jsonb_build_array(jsonb_build_object('channel',lower(h.data->>'canal_contacto_preferido'),'accepted',h.accepts_notifications IS TRUE))) AS consents
        FROM household h JOIN ingestion e ON e.id=h.ingestion_id AND e.status='published' AND e.deleted_at IS NULL
        JOIN property p ON p.ingestion_id=h.ingestion_id AND p.property_id=h.property_id AND p.deleted_at IS NULL
        JOIN risk_result r ON r.ingestion_id=p.ingestion_id AND r.property_id=p.property_id
          AND r.method_id=$3 AND r.deleted_at IS NULL
        LEFT JOIN LATERAL (
          SELECT min(COALESCE(feature #>> '{properties,zoneName}', feature #>> '{properties,nombre_zona}')) AS zone_name FROM zone_feature
          WHERE ingestion_id=p.ingestion_id AND zone_id=p.zone_id AND deleted_at IS NULL
        ) z ON true
        LEFT JOIN LATERAL (
          SELECT max(updated_at) AS updated_at,
            jsonb_agg(jsonb_build_object('channel',channel,'accepted',accepted) ORDER BY channel) AS consents
          FROM family_consent
          WHERE ingestion_id=h.ingestion_id AND household_id=h.household_id AND deleted_at IS NULL
        ) c ON true
        WHERE h.ingestion_id=$1 AND h.household_id=$2 AND h.deleted_at IS NULL`,
      [...params, process.env.RISK_METHOD_ID ?? "OFICIAL-1"]);
      if (!profile || !Object.hasOwn(recommendations, profile.hazard_type)) {
        throw new ServiceUnavailableException("La información de su vivienda aún no está disponible");
      }
      return {
        level: profile.level, neighborhood: profile.neighborhood, zoneName: profile.zone_name, hazardType: profile.hazard_type,
        whatToDo: whatToDoFor(profile.hazard_type, profile.level),
        acceptsNotifications: profile.accepts_notifications, updatedAt: profile.updated_at.toISOString(),
        consents: profile.consents.filter(({ channel }) => channel === "sms" || channel === "whatsapp" || channel === "email" || channel === "push"),
        provenance: "calculated" as const,
      };
    });
  }

  private async linkedHousehold(client: PoolClient, user: string, token?: string) {
    // Serializes links of the same account and keeps the invitation single-use.
    await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", [user]);
    const { rows: [link] } = await client.query<HouseholdKey>(`SELECT h.ingestion_id,h.household_id FROM family_link v
      JOIN household h ON h.ingestion_id=v.ingestion_id AND h.household_id=v.household_id JOIN ingestion e ON e.id=h.ingestion_id
      WHERE v.user_id=$1 AND v.deleted_at IS NULL AND h.deleted_at IS NULL
        AND e.status='published' AND e.deleted_at IS NULL FOR UPDATE OF h`, [user]);
    if (link) return link;
    if (!token) throw new ForbiddenException("Se requiere un enlace de familia válido");
    const hash = hashInvitation(token);
    if (!hash) throw new GoneException({ code: "INVITATION_EXPIRED", message: "Enlace de familia inválido o agotado" });
    const previous = await client.query("SELECT 1 FROM family_link WHERE user_id=$1", [user]);
    if (previous.rowCount) throw new ForbiddenException("La vinculación de familia ya no está vigente");
    const household = await this.consumeInvitation(client, hash);
    await this.linkFamily(client, user, household);
    return household;
  }

  private async consumeInvitation(client: PoolClient, hash: string): Promise<HouseholdKey> {
    const { rows: [invitation] } = await client.query<HouseholdKey>(`UPDATE family_invitation i
      SET remaining_uses=i.remaining_uses-1, used_at=now() FROM household h, ingestion e
      WHERE i.token_hash=$1 AND i.deleted_at IS NULL AND i.expires_at>now() AND i.remaining_uses>0
        AND h.ingestion_id=i.ingestion_id AND h.household_id=i.household_id AND h.deleted_at IS NULL
        AND e.id=i.ingestion_id AND e.status='published' AND e.deleted_at IS NULL
      RETURNING i.ingestion_id,i.household_id`, [hash]);
    if (!invitation) throw new GoneException({ code: "INVITATION_EXPIRED", message: "Enlace de familia inválido o agotado" });
    return invitation;
  }

  private async linkFamily(client: PoolClient, user: string, household: HouseholdKey) {
    await client.query("INSERT INTO family_link (user_id, ingestion_id, household_id) VALUES ($1,$2,$3)",
      [user, household.ingestion_id, household.household_id]);
  }

  private async inTransaction<T>(operation: (client: PoolClient) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      const result = await operation(client);
      await client.query("COMMIT");
      return result;
    } catch (error) {
      await client.query("ROLLBACK");
      if ((error as { code?: string }).code === "42P01") {
        throw new ServiceUnavailableException("Los datos requeridos aún no están disponibles");
      }
      throw error;
    } finally {
      client.release();
    }
  }
}
