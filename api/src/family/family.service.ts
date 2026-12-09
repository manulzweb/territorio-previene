import { randomUUID } from "node:crypto";
import { ForbiddenException, GoneException, Inject, Injectable, NotFoundException, ServiceUnavailableException } from "@nestjs/common";
import type { Pool, PoolClient } from "pg";
import { PG_POOL } from "../db/db.module.js";
import type { Channel } from "../notifications/notification-provider.js";
import { createInvitationToken, hashInvitation } from "./invitation.js";

type HazardType = "inundacion" | "deslizamiento" | "incendio_forestal";
interface HouseholdKey { ingestion_id: string; household_id: string }
interface ProfileRow {
  nivel: keyof typeof levels;
  barrio: string;
  nombre_zona: string;
  tipo_amenaza: HazardType;
  acepta_notificaciones: boolean;
  updated_at: Date;
  consents: Array<{ channel: Channel; accepted: boolean }>;
}

const levels = { bajo: "low", medio: "medium", alto: "high", critico: "critical" } as const;
const hazards = { inundacion: "flood", deslizamiento: "landslide", incendio_forestal: "wildfire" } as const;

const recommendations: Record<HazardType, string> = {
  inundacion: "Aléjate de los arroyos y evita cruzar vías inundadas.",
  deslizamiento: "Si observas grietas nuevas o movimiento del suelo, aléjate de la ladera y avisa a emergencias.",
  incendio_forestal: "Si hay fuego o humo cerca, aléjate de la vegetación y sigue las instrucciones de emergencia.",
};

@Injectable()
export class FamilyService {
  constructor(@Inject(PG_POOL) private readonly pool: Pool) {}

  async issueInvitation(householdId: string, actor: string) {
    const token = createInvitationToken();
    const { rows: [record] } = await this.pool.query<{ expires_at: Date }>(`INSERT INTO family_invitation
      (token_hash, ingestion_id, household_id, created_by)
      SELECT $1,h.ingesta_id,h.id_hogar,$3 FROM hogar h JOIN ingesta e ON e.id=h.ingesta_id
      WHERE h.id_hogar=$2 AND h.deleted_at IS NULL AND e.estado='publicada' AND e.deleted_at IS NULL
      RETURNING expires_at`, [hashInvitation(token), householdId, actor]);
    if (!record) throw new NotFoundException("Hogar no disponible");
    return { url: `/familia#invitation=${token}`, expiresAt: record.expires_at.toISOString() };
  }

  async revokeInvitations(householdId: string, actor: string) {
    await this.pool.query(`UPDATE family_invitation i SET deleted_at=now(), deactivated_by=$2
      FROM ingesta e WHERE e.id=i.ingestion_id AND e.estado='publicada' AND e.deleted_at IS NULL
        AND i.household_id=$1 AND i.deleted_at IS NULL`, [householdId, actor]);
  }

  async anonymizeHousehold(household: HouseholdKey, actor: string) {
    await this.inTransaction(async (client) => {
      const params = [household.ingestion_id, household.household_id, actor];
      await client.query(`UPDATE hogar SET datos='{}'::jsonb, acepta_notificaciones=false,
        num_personas=NULL, id_inmueble=$3, deleted_at=now()
        WHERE ingesta_id=$1 AND id_hogar=$2 AND deleted_at IS NULL`,
      [household.ingestion_id, household.household_id, `anonymized-${randomUUID()}`]);
      await client.query(`UPDATE family_invitation SET deleted_at=now(), deactivated_by=$3
        WHERE ingestion_id=$1 AND household_id=$2 AND deleted_at IS NULL`, params);
      await client.query(`UPDATE family_link SET deleted_at=now(), deactivated_by=$3
        WHERE ingestion_id=$1 AND household_id=$2 AND deleted_at IS NULL`, params);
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
          SELECT h.ingesta_id,h.id_hogar,lower(h.datos->>'canal_contacto_preferido'),h.acepta_notificaciones IS TRUE
          FROM hogar h WHERE h.ingesta_id=$1 AND h.id_hogar=$2
            AND lower(h.datos->>'canal_contacto_preferido') IN ('sms','whatsapp') AND NOT EXISTS (
              SELECT 1 FROM family_consent c WHERE c.ingestion_id=h.ingesta_id AND c.household_id=h.id_hogar)
          ON CONFLICT DO NOTHING`, params);
        await client.query(`INSERT INTO family_consent (ingestion_id, household_id, channel, accepted)
          VALUES ($1,$2,$3,$4) ON CONFLICT (ingestion_id,household_id,channel) DO UPDATE
          SET accepted=EXCLUDED.accepted, updated_at=now(), deleted_at=NULL, deactivated_by=NULL`,
        [...params, consent.channel, consent.accepted]);
        await client.query(`UPDATE hogar h SET acepta_notificaciones=EXISTS (
          SELECT 1 FROM family_consent c WHERE c.ingestion_id=h.ingesta_id AND c.household_id=h.id_hogar
            AND c.accepted IS TRUE AND c.deleted_at IS NULL)
          WHERE h.ingesta_id=$1 AND h.id_hogar=$2`, params);
      }

      const { rows: [profile] } = await client.query<ProfileRow>(`SELECT r.nivel, COALESCE(i.barrio, '') AS barrio,
        i.tipo_amenaza, COALESCE(z.nombre_zona, i.id_zona, '') AS nombre_zona,
        h.acepta_notificaciones IS TRUE AS acepta_notificaciones, COALESCE(c.actualizada, e.publicada_en, e.creada_en) AS updated_at,
        COALESCE(c.consents, jsonb_build_array(jsonb_build_object('channel',lower(h.datos->>'canal_contacto_preferido'),'accepted',h.acepta_notificaciones IS TRUE))) AS consents
        FROM hogar h JOIN ingesta e ON e.id=h.ingesta_id AND e.estado='publicada' AND e.deleted_at IS NULL
        JOIN inmueble i ON i.ingesta_id=h.ingesta_id AND i.id_inmueble=h.id_inmueble AND i.deleted_at IS NULL
        JOIN resultado_riesgo r ON r.ingesta_id=i.ingesta_id AND r.id_inmueble=i.id_inmueble
          AND r.method_id=$3 AND r.deleted_at IS NULL
        LEFT JOIN LATERAL (
          SELECT min(feature #>> '{properties,nombre_zona}') AS nombre_zona FROM zona_elemento
          WHERE ingesta_id=i.ingesta_id AND id_zona=i.id_zona AND deleted_at IS NULL
        ) z ON true
        LEFT JOIN LATERAL (
          SELECT max(updated_at) AS actualizada,
            jsonb_agg(jsonb_build_object('channel',channel,'accepted',accepted) ORDER BY channel) AS consents
          FROM family_consent
          WHERE ingestion_id=h.ingesta_id AND household_id=h.id_hogar AND deleted_at IS NULL
        ) c ON true
        WHERE h.ingesta_id=$1 AND h.id_hogar=$2 AND h.deleted_at IS NULL`,
      [...params, process.env.RISK_METHOD_ID ?? "OFICIAL-1"]);
      if (!profile || !Object.hasOwn(recommendations, profile.tipo_amenaza)) {
        throw new ServiceUnavailableException("La ficha de riesgo aún no está disponible");
      }
      return {
        level: levels[profile.nivel], neighborhood: profile.barrio, zoneName: profile.nombre_zona, hazardType: hazards[profile.tipo_amenaza],
        whatToDo: ["Identifica la ruta de evacuación y el punto de encuentro de tu barrio.", recommendations[profile.tipo_amenaza]],
        acceptsNotifications: profile.acepta_notificaciones, updatedAt: profile.updated_at.toISOString(),
        consents: profile.consents.filter(({ channel }) => channel === "sms" || channel === "whatsapp"),
        provenance: "calculated" as const,
      };
    });
  }

  private async linkedHousehold(client: PoolClient, user: string, token?: string) {
    // Serializa las vinculaciones de la misma cuenta y conserva el uso único del enlace.
    await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", [user]);
    const { rows: [link] } = await client.query<HouseholdKey>(`SELECT h.ingesta_id AS ingestion_id,h.id_hogar AS household_id FROM family_link v
      JOIN hogar h ON h.ingesta_id=v.ingestion_id AND h.id_hogar=v.household_id JOIN ingesta e ON e.id=h.ingesta_id
      WHERE v.user_id=$1 AND v.deleted_at IS NULL AND h.deleted_at IS NULL
        AND e.estado='publicada' AND e.deleted_at IS NULL FOR UPDATE OF h`, [user]);
    if (link) return link;
    if (!token) throw new ForbiddenException("Se requiere un enlace de familia válido");
    const hash = hashInvitation(token);
    if (!hash) throw new GoneException({ code: "INVITATION_EXPIRED", message: "Enlace de familia inválido o agotado" });
    const previous = await client.query("SELECT 1 FROM family_link WHERE user_id=$1", [user]);
    if (previous.rowCount) throw new ForbiddenException("La vinculación de familia ya no está vigente");
    const { rows: [invitation] } = await client.query<HouseholdKey>(`UPDATE family_invitation i
      SET remaining_uses=i.remaining_uses-1 FROM hogar h, ingesta e
      WHERE i.token_hash=$1 AND i.deleted_at IS NULL AND i.expires_at>now() AND i.remaining_uses>0
        AND h.ingesta_id=i.ingestion_id AND h.id_hogar=i.household_id AND h.deleted_at IS NULL
        AND e.id=i.ingestion_id AND e.estado='publicada' AND e.deleted_at IS NULL
      RETURNING i.ingestion_id,i.household_id`, [hash]);
    if (!invitation) throw new GoneException({ code: "INVITATION_EXPIRED", message: "Enlace de familia inválido o agotado" });
    await client.query("INSERT INTO family_link (user_id, ingestion_id, household_id) VALUES ($1,$2,$3)",
      [user, invitation.ingestion_id, invitation.household_id]);
    return invitation;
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
        throw new ServiceUnavailableException("Los datos requeridos para la ficha aún no están disponibles");
      }
      throw error;
    } finally {
      client.release();
    }
  }
}
