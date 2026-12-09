import { randomUUID } from "node:crypto";
import { ConflictException, Inject, Injectable, NotFoundException } from "@nestjs/common";
import type { Pool, PoolClient } from "pg";
import { PG_POOL } from "../db/db.module.js";
import { type Canal, type NotificationProvider, SimulationProvider, TwilioProvider } from "./notification-provider.js";

export interface NotificacionNueva {
  id_zona: string;
  canal: Canal;
  tipo: "alerta_zona" | "mensaje_hogares";
}

interface Audiencia {
  ingesta_id: string;
  nombre_zona: string;
  hogares_total: number;
  hogares_elegibles: number;
}

interface Fila extends Audiencia, NotificacionNueva {
  id: string;
  mensaje: string;
  estado: "borrador" | "aprobada" | "enviada_simulada" | "fallida";
  creada_en: Date;
  aprobada_en: Date | null;
  procedencia: "simulacion_notificacion" | "calculado";
}

function respuesta(fila: Fila) {
  return {
    id: fila.id, id_zona: fila.id_zona, nombre_zona: fila.nombre_zona,
    canal: fila.canal, tipo: fila.tipo, mensaje: fila.mensaje, estado: fila.estado,
    hogaresTotal: fila.hogares_total, hogaresElegibles: fila.hogares_elegibles,
    creadaEn: fila.creada_en.toISOString(), aprobadaEn: fila.aprobada_en?.toISOString() ?? null,
    procedencia: fila.procedencia,
  };
}

const audienciaSql = `SELECT e.id AS ingesta_id, z.nombre_zona, count(h.id_hogar)::int AS hogares_total,
    (count(h.id_hogar) FILTER (WHERE h.acepta_notificaciones IS TRUE AND
      COALESCE(c.acepta, lower(h.datos->>'canal_contacto_preferido')=$2 AND NOT EXISTS (
        SELECT 1 FROM familia_consentimiento previo WHERE previo.ingesta_id=h.ingesta_id AND previo.id_hogar=h.id_hogar
      ), false)))::int AS hogares_elegibles
  FROM ingesta e
  JOIN LATERAL (
    SELECT min(feature #>> '{properties,nombre_zona}') AS nombre_zona FROM zona_elemento
    WHERE ingesta_id=e.id AND id_zona=$1 AND deleted_at IS NULL
  ) z ON z.nombre_zona IS NOT NULL
  LEFT JOIN inmueble i ON i.ingesta_id=e.id AND i.id_zona=$1 AND i.deleted_at IS NULL
  LEFT JOIN hogar h ON h.ingesta_id=e.id AND h.id_inmueble=i.id_inmueble AND h.deleted_at IS NULL
  LEFT JOIN familia_consentimiento c ON c.ingesta_id=h.ingesta_id AND c.id_hogar=h.id_hogar
    AND c.canal=$2 AND c.deleted_at IS NULL
  WHERE e.estado='publicada' AND e.deleted_at IS NULL GROUP BY e.id, z.nombre_zona`;

@Injectable()
export class NotificacionesService {
  private readonly proveedor: NotificationProvider = process.env.APP_MODE === "production"
    && process.env.NOTIFICATION_PROVIDER === "twilio" ? new TwilioProvider(process.env) : new SimulationProvider();

  constructor(@Inject(PG_POOL) private readonly pool: Pool) {}

  async listar() {
    const { rows } = await this.pool.query<Fila>("SELECT * FROM notificacion WHERE deleted_at IS NULL ORDER BY creada_en DESC, id");
    return rows.map(respuesta);
  }

  async crear(nueva: NotificacionNueva) {
    const { rows: [audiencia] } = await this.pool.query<Audiencia>(audienciaSql, [nueva.id_zona, nueva.canal]);
    if (!audiencia) throw new NotFoundException("Zona de notificación no disponible");
    const categoria = nueva.tipo === "alerta_zona" ? "Alerta preventiva" : "Mensaje preventivo";
    const etiqueta = this.proveedor.simulado ? "PRUEBA · SIMULADO" : "PRUEBA";
    const mensaje = `${etiqueta}. ${categoria} para ${audiencia.nombre_zona}. Sigue las indicaciones oficiales de prevención.`;
    const { rows: [fila] } = await this.pool.query<Fila>(`INSERT INTO notificacion
      (id, ingesta_id, id_zona, nombre_zona, canal, tipo, mensaje, hogares_total, hogares_elegibles, procedencia)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
    [randomUUID(), audiencia.ingesta_id, nueva.id_zona, audiencia.nombre_zona, nueva.canal, nueva.tipo,
      mensaje, audiencia.hogares_total, audiencia.hogares_elegibles, this.proveedor.simulado ? "simulacion_notificacion" : "calculado"]);
    return respuesta(fila);
  }

  async aprobar(id: string, actor: string) {
    const cliente = await this.pool.connect();
    let aprobada: Fila;
    try {
      await cliente.query("BEGIN");
      const { rows: [borrador] } = await cliente.query<Fila>(
        "SELECT * FROM notificacion WHERE id=$1 AND deleted_at IS NULL FOR UPDATE", [id]);
      if (!borrador) throw new NotFoundException("Notificación no disponible");
      if (borrador.estado !== "borrador") throw new ConflictException("La notificación ya fue procesada");
      const { rows: [audiencia] } = await cliente.query<Audiencia>(audienciaSql, [borrador.id_zona, borrador.canal]);
      if (!audiencia || audiencia.ingesta_id !== borrador.ingesta_id || audiencia.hogares_total !== borrador.hogares_total
        || audiencia.hogares_elegibles !== borrador.hogares_elegibles
        || this.proveedor.simulado !== (borrador.procedencia === "simulacion_notificacion")) {
        throw new ConflictException("La audiencia o el modo cambió. Genera una nueva vista previa");
      }
      if (!audiencia.hogares_elegibles) throw new ConflictException("No hay hogares elegibles para este canal");
      const { rows: [fila] } = await cliente.query<Fila>(
        "UPDATE notificacion SET estado='aprobada', aprobada_en=now() WHERE id=$1 RETURNING *", [id]);
      aprobada = fila;
      await this.auditar(cliente, actor, "notificacion_aprobada", aprobada, {});
      await this.auditar(cliente, actor, "notificacion_intento", aprobada, { simulado: this.proveedor.simulado });
      await cliente.query("COMMIT");
    } catch (error) {
      await cliente.query("ROLLBACK");
      throw error;
    } finally {
      cliente.release();
    }

    let resultado = { aceptados: 0, fallidos: 1 };
    try {
      resultado = await this.proveedor.enviar(aprobada.canal, aprobada.mensaje, aprobada.hogares_elegibles);
    } catch {
      // El acuse solo conserva conteos. Nunca se registran errores del proveedor ni números.
    }
    const estado = resultado.fallidos ? "fallida" : this.proveedor.simulado ? "enviada_simulada" : "aprobada";
    const { rows: [enviada] } = await this.pool.query<Fila>(`WITH finalizada AS (
      UPDATE notificacion SET estado=$2 WHERE id=$1 AND deleted_at IS NULL RETURNING *
    ), registro AS (
      INSERT INTO auditoria (actor_id, accion, ingesta_id, detalle)
      SELECT $3, 'notificacion_resultado', ingesta_id, $4::jsonb FROM finalizada
    ) SELECT * FROM finalizada`, [id, estado, actor, { id, ...resultado, simulado: this.proveedor.simulado }]);
    return respuesta(enviada ?? aprobada);
  }

  private async auditar(cliente: PoolClient, actor: string, accion: string, fila: Fila, detalle: object) {
    await cliente.query("INSERT INTO auditoria (actor_id, accion, ingesta_id, detalle) VALUES ($1,$2,$3,$4)",
      [actor, accion, fila.ingesta_id, { id: fila.id, ...detalle }]);
  }
}
