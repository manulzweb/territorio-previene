import type { RiskLevel } from "../plan/types.js";
import { randomUUID } from "node:crypto";
import { ConflictException, ForbiddenException, GoneException, Inject, Injectable, NotFoundException, ServiceUnavailableException } from "@nestjs/common";
import type { Pool, PoolClient } from "pg";
import { PG_POOL } from "../db/db.module.js";
import QRCode from "qrcode";
import { auth } from "../auth/auth.js";
import { createInvitationToken, hashInvitation } from "./invitation.js";

type Channel = "sms" | "whatsapp" | "email";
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

  async issueInvitation(householdId: string, actor: string) {
    const token = createInvitationToken();
    const frontendOrigin = (process.env.TRUSTED_ORIGINS ?? "http://localhost:5173").split(",")[0].trim();
    const url = new URL(`/family/invitation#invitation=${token}`, frontendOrigin).toString();
    const qrSvg = await QRCode.toString(url, { type: "svg" });
    const { rows: [record] } = await this.pool.query<{ expires_at: Date }>(`INSERT INTO family_invitation
      (token_hash, ingestion_id, household_id, created_by)
      SELECT $1,h.ingestion_id,h.household_id,$3 FROM household h JOIN ingestion e ON e.id=h.ingestion_id
      WHERE h.household_id=$2 AND h.deleted_at IS NULL AND e.status='published' AND e.deleted_at IS NULL
      RETURNING expires_at`, [hashInvitation(token), householdId, actor]);
    if (!record) throw new NotFoundException("Hogar no disponible");
    return { url, qrSvg, expiresAt: record.expires_at.toISOString() };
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
        consents: profile.consents.filter(({ channel }) => channel === "sms" || channel === "whatsapp" || channel === "email"),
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
      SET remaining_uses=i.remaining_uses-1 FROM household h, ingestion e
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
