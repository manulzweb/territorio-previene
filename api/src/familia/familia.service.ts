import { randomUUID } from "node:crypto";
import { ForbiddenException, GoneException, Inject, Injectable, NotFoundException, ServiceUnavailableException } from "@nestjs/common";
import type { Pool, PoolClient } from "pg";
import { PG_POOL } from "../db/db.module.js";
import type { Canal } from "../notificaciones/notification-provider.js";
import type { Nivel } from "../plan/tipos.js";
import { crearTokenFamilia, hashInvitacion } from "./invitacion.js";

type Amenaza = "inundacion" | "deslizamiento" | "incendio_forestal";
interface Hogar { ingesta_id: string; id_hogar: string }
interface Ficha {
  nivel: Nivel;
  barrio: string;
  nombre_zona: string;
  tipo_amenaza: Amenaza;
  acepta_notificaciones: boolean;
  actualizada_en: Date;
}

const recomendaciones: Record<Amenaza, string> = {
  inundacion: "Aléjate de los arroyos y evita cruzar vías inundadas.",
  deslizamiento: "Si observas grietas nuevas o movimiento del suelo, aléjate de la ladera y avisa a emergencias.",
  incendio_forestal: "Si hay fuego o humo cerca, aléjate de la vegetación y sigue las instrucciones de emergencia.",
};

@Injectable()
export class FamiliaService {
  constructor(@Inject(PG_POOL) private readonly pool: Pool) {}

  async emitirInvitacion(idHogar: string, actor: string) {
    const token = crearTokenFamilia();
    const { rows: [registro] } = await this.pool.query<{ vence_en: Date }>(`INSERT INTO familia_invitacion
      (token_hash, ingesta_id, id_hogar, creada_por)
      SELECT $1,h.ingesta_id,h.id_hogar,$3 FROM hogar h JOIN ingesta e ON e.id=h.ingesta_id
      WHERE h.id_hogar=$2 AND h.deleted_at IS NULL AND e.estado='publicada' AND e.deleted_at IS NULL
      RETURNING vence_en`, [hashInvitacion(token), idHogar, actor]);
    if (!registro) throw new NotFoundException("Hogar no disponible");
    return { enlace: `/familia#invitacion=${token}`, venceEn: registro.vence_en.toISOString() };
  }

  async revocarInvitaciones(idHogar: string, actor: string) {
    await this.pool.query(`UPDATE familia_invitacion i SET deleted_at=now(), desactivado_por=$2
      FROM ingesta e WHERE e.id=i.ingesta_id AND e.estado='publicada' AND e.deleted_at IS NULL
        AND i.id_hogar=$1 AND i.deleted_at IS NULL`, [idHogar, actor]);
  }

  async anonimizarHogar(hogar: Hogar, actor: string) {
    await this.enTransaccion(async (cliente) => {
      const params = [hogar.ingesta_id, hogar.id_hogar, actor];
      await cliente.query(`UPDATE hogar SET datos='{}'::jsonb, acepta_notificaciones=false,
        num_personas=NULL, id_inmueble=$3, deleted_at=now()
        WHERE ingesta_id=$1 AND id_hogar=$2 AND deleted_at IS NULL`,
      [hogar.ingesta_id, hogar.id_hogar, `anonimizado-${randomUUID()}`]);
      await cliente.query(`UPDATE familia_invitacion SET deleted_at=now(), desactivado_por=$3
        WHERE ingesta_id=$1 AND id_hogar=$2 AND deleted_at IS NULL`, params);
      await cliente.query(`UPDATE familia_vinculo SET deleted_at=now(), desactivado_por=$3
        WHERE ingesta_id=$1 AND id_hogar=$2 AND deleted_at IS NULL`, params);
      await cliente.query(`UPDATE familia_consentimiento SET acepta=false, actualizado_en=now(), deleted_at=now(), desactivado_por=$3
        WHERE ingesta_id=$1 AND id_hogar=$2 AND deleted_at IS NULL`, params);
    });
  }

  async consultar(usuario: string, token?: string, consentimiento?: { canal: Canal; acepta: boolean }) {
    return this.enTransaccion(async (cliente) => {
      const hogar = await this.hogarVinculado(cliente, usuario, token);
      const params = [hogar.ingesta_id, hogar.id_hogar];
      if (consentimiento) {
        await cliente.query(`INSERT INTO familia_consentimiento (ingesta_id,id_hogar,canal,acepta)
          SELECT h.ingesta_id,h.id_hogar,lower(h.datos->>'canal_contacto_preferido'),h.acepta_notificaciones IS TRUE
          FROM hogar h WHERE h.ingesta_id=$1 AND h.id_hogar=$2
            AND lower(h.datos->>'canal_contacto_preferido') IN ('sms','whatsapp') AND NOT EXISTS (
              SELECT 1 FROM familia_consentimiento c WHERE c.ingesta_id=h.ingesta_id AND c.id_hogar=h.id_hogar)
          ON CONFLICT DO NOTHING`, params);
        await cliente.query(`INSERT INTO familia_consentimiento (ingesta_id, id_hogar, canal, acepta)
          VALUES ($1,$2,$3,$4) ON CONFLICT (ingesta_id,id_hogar,canal) DO UPDATE
          SET acepta=EXCLUDED.acepta, actualizado_en=now(), deleted_at=NULL, desactivado_por=NULL`,
        [...params, consentimiento.canal, consentimiento.acepta]);
        await cliente.query(`UPDATE hogar h SET acepta_notificaciones=EXISTS (
          SELECT 1 FROM familia_consentimiento c WHERE c.ingesta_id=h.ingesta_id AND c.id_hogar=h.id_hogar
            AND c.acepta IS TRUE AND c.deleted_at IS NULL)
          WHERE h.ingesta_id=$1 AND h.id_hogar=$2`, params);
      }

      const { rows: [ficha] } = await cliente.query<Ficha>(`SELECT r.nivel, COALESCE(i.barrio, '') AS barrio,
        i.tipo_amenaza, COALESCE(z.nombre_zona, i.id_zona, '') AS nombre_zona,
        h.acepta_notificaciones IS TRUE AS acepta_notificaciones, COALESCE(c.actualizada, e.publicada_en, e.creada_en) AS actualizada_en
        FROM hogar h JOIN ingesta e ON e.id=h.ingesta_id AND e.estado='publicada' AND e.deleted_at IS NULL
        JOIN inmueble i ON i.ingesta_id=h.ingesta_id AND i.id_inmueble=h.id_inmueble AND i.deleted_at IS NULL
        JOIN resultado_riesgo r ON r.ingesta_id=i.ingesta_id AND r.id_inmueble=i.id_inmueble
          AND r.method_id=$3 AND r.deleted_at IS NULL
        LEFT JOIN LATERAL (
          SELECT min(feature #>> '{properties,nombre_zona}') AS nombre_zona FROM zona_elemento
          WHERE ingesta_id=i.ingesta_id AND id_zona=i.id_zona AND deleted_at IS NULL
        ) z ON true
        LEFT JOIN LATERAL (
          SELECT max(actualizado_en) AS actualizada FROM familia_consentimiento
          WHERE ingesta_id=h.ingesta_id AND id_hogar=h.id_hogar AND deleted_at IS NULL
        ) c ON true
        WHERE h.ingesta_id=$1 AND h.id_hogar=$2 AND h.deleted_at IS NULL`,
      [...params, process.env.RISK_METHOD_ID ?? "OFICIAL-1"]);
      if (!ficha || !Object.hasOwn(recomendaciones, ficha.tipo_amenaza)) {
        throw new ServiceUnavailableException("La ficha de riesgo aún no está disponible");
      }
      return {
        nivel: ficha.nivel, barrio: ficha.barrio, nombre_zona: ficha.nombre_zona, tipo_amenaza: ficha.tipo_amenaza,
        queHacer: ["Identifica la ruta de evacuación y el punto de encuentro de tu barrio.", recomendaciones[ficha.tipo_amenaza]],
        aceptaNotificaciones: ficha.acepta_notificaciones, actualizadaEn: ficha.actualizada_en.toISOString(),
        procedencia: "calculado" as const,
      };
    });
  }

  private async hogarVinculado(cliente: PoolClient, usuario: string, token?: string) {
    // Serializa las vinculaciones de la misma cuenta y conserva el uso único del enlace.
    await cliente.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", [usuario]);
    const { rows: [vinculo] } = await cliente.query<Hogar>(`SELECT h.ingesta_id,h.id_hogar FROM familia_vinculo v
      JOIN hogar h USING (ingesta_id,id_hogar) JOIN ingesta e ON e.id=h.ingesta_id
      WHERE v.usuario_id=$1 AND v.deleted_at IS NULL AND h.deleted_at IS NULL
        AND e.estado='publicada' AND e.deleted_at IS NULL FOR UPDATE OF h`, [usuario]);
    if (vinculo) return vinculo;
    if (!token) throw new ForbiddenException("Se requiere un enlace de familia válido");
    const hash = hashInvitacion(token);
    if (!hash) throw new GoneException("Enlace de familia inválido o agotado");
    const anterior = await cliente.query("SELECT 1 FROM familia_vinculo WHERE usuario_id=$1", [usuario]);
    if (anterior.rowCount) throw new ForbiddenException("La vinculación de familia ya no está vigente");
    const { rows: [invitacion] } = await cliente.query<Hogar>(`UPDATE familia_invitacion i
      SET usos_restantes=i.usos_restantes-1 FROM hogar h, ingesta e
      WHERE i.token_hash=$1 AND i.deleted_at IS NULL AND i.vence_en>now() AND i.usos_restantes>0
        AND h.ingesta_id=i.ingesta_id AND h.id_hogar=i.id_hogar AND h.deleted_at IS NULL
        AND e.id=i.ingesta_id AND e.estado='publicada' AND e.deleted_at IS NULL
      RETURNING i.ingesta_id,i.id_hogar`, [hash]);
    if (!invitacion) throw new GoneException("Enlace de familia inválido o agotado");
    await cliente.query("INSERT INTO familia_vinculo (usuario_id, ingesta_id, id_hogar) VALUES ($1,$2,$3)",
      [usuario, invitacion.ingesta_id, invitacion.id_hogar]);
    return invitacion;
  }

  private async enTransaccion<T>(operacion: (cliente: PoolClient) => Promise<T>): Promise<T> {
    const cliente = await this.pool.connect();
    try {
      await cliente.query("BEGIN");
      const resultado = await operacion(cliente);
      await cliente.query("COMMIT");
      return resultado;
    } catch (error) {
      await cliente.query("ROLLBACK");
      if ((error as { code?: string }).code === "42P01") {
        throw new ServiceUnavailableException("Los datos requeridos para la ficha aún no están disponibles");
      }
      throw error;
    } finally {
      cliente.release();
    }
  }
}
