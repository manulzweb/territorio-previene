import { Inject, Injectable } from "@nestjs/common";
import type { Pool } from "pg";
import { PG_POOL } from "../db/db.module.js";
import { CORTES_OFICIAL_1, PESOS_OFICIAL_1 } from "./config.js";
import { type RiesgoPort, RiesgoNoDisponibleError } from "./riesgo.port.js";
import type { Componentes, EdicionRiesgo, InmuebleRiesgo, Nivel, PerfilRiesgo } from "./tipos.js";
import { NIVELES } from "./tipos.js";

interface Fila {
  id_inmueble: string;
  puntaje: string | number;
  nivel: string;
  componentes: Record<string, unknown>;
  banderas: unknown;
  id_zona: string | null;
  tipo_amenaza: string | null;
  num_personas: number | null;
  dato_imputado: boolean;
  construccion_nueva_sin_visita: boolean;
  datos: Record<string, unknown>;
}

function numero(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function texto(v: unknown): string | null {
  return typeof v === "string" && v.trim() !== "" ? v : null;
}

function banderasDe(v: unknown): string[] {
  if (Array.isArray(v)) return v.filter((x): x is string => typeof x === "string");
  if (v && typeof v === "object") return Object.entries(v).filter(([, val]) => Boolean(val)).map(([k]) => k);
  return [];
}

/** R_ref no se persiste: se deriva de filas sin tope (puntaje < 100), donde puntaje = 100·R_bruto/R_ref. */
export function derivarRRef(filas: Array<{ puntaje: number; componentes: Componentes }>, w1: number, w2: number): number {
  const candidatos = filas
    .filter((f) => f.puntaje >= 10 && f.puntaje < 100)
    .map((f) => (100 * f.componentes.A * (w1 * f.componentes.VF + w2 * f.componentes.VS) * f.componentes.E) / f.puntaje)
    .sort((a, b) => a - b);
  if (candidatos.length === 0) throw new RiesgoNoDisponibleError("No hay inmuebles suficientes para derivar R_ref del perfil de riesgo.");
  return candidatos[Math.floor(candidatos.length / 2)];
}

/**
 * Adaptador Postgres: lee `resultado_riesgo` (codex-risk, T04) unido a `inmueble` y `hogar` (claude-backend, T03).
 * El perfil (pesos y cortes) se toma de OFICIAL-1 (docs/sdd/09) hasta que el Risk Engine exponga el suyo
 * (petición abierta en BOARD.md); `verificarConsistencia` detecta si dejaron de coincidir.
 */
@Injectable()
export class PgRiesgoAdapter implements RiesgoPort {
  constructor(@Inject(PG_POOL) private readonly pool: Pool) {}

  async edicionVigente(): Promise<EdicionRiesgo | null> {
    const vigente = await this.pool.query<{ id: string }>(
      "SELECT id FROM ingesta WHERE estado = 'publicada' AND deleted_at IS NULL",
    );
    const ingestaId = vigente.rows[0]?.id;
    if (!ingestaId) return null;
    const methodId = process.env.RISK_METHOD_ID ?? "OFICIAL-1";

    let filas: Fila[];
    try {
      filas = (await this.pool.query<Fila>(
        `SELECT r.id_inmueble, r.puntaje, r.nivel, r.componentes, r.banderas,
                i.id_zona, i.tipo_amenaza, i.num_personas, i.dato_imputado, i.construccion_nueva_sin_visita, i.datos
           FROM resultado_riesgo r
           JOIN inmueble i ON i.ingesta_id = r.ingesta_id AND i.id_inmueble = r.id_inmueble
          WHERE r.ingesta_id = $1 AND r.method_id = $2 AND r.deleted_at IS NULL AND i.deleted_at IS NULL`,
        [ingestaId, methodId],
      )).rows;
    } catch (e) {
      if ((e as { code?: string }).code === "42P01") {
        throw new RiesgoNoDisponibleError("La tabla resultado_riesgo no existe: el Risk Engine (T04) aún no está desplegado.");
      }
      throw e;
    }
    if (filas.length === 0) {
      throw new RiesgoNoDisponibleError(`La edición ${ingestaId} no tiene riesgo calculado para ${methodId}.`);
    }

    const hogares = await this.pool.query<{ id_inmueble: string; hogares: string; aceptan: string }>(
      `SELECT id_inmueble, count(*) AS hogares, count(*) FILTER (WHERE acepta_notificaciones IS TRUE) AS aceptan
         FROM hogar WHERE ingesta_id = $1 AND deleted_at IS NULL GROUP BY id_inmueble`,
      [ingestaId],
    );
    const porInmueble = new Map(hogares.rows.map((h) => [h.id_inmueble, h]));

    const inmuebles: InmuebleRiesgo[] = filas.map((f) => {
      const c = f.componentes;
      const banderas = new Set(banderasDe(f.banderas));
      if (f.dato_imputado) banderas.add("dato_imputado");
      if (f.construccion_nueva_sin_visita) banderas.add("construccion_nueva_sin_visita");
      const h = porInmueble.get(f.id_inmueble);
      const nivel = (NIVELES as readonly string[]).includes(f.nivel) ? (f.nivel as Nivel) : "bajo";
      return {
        idInmueble: f.id_inmueble,
        idZona: f.id_zona ?? "SIN-ZONA",
        tipoAmenaza: f.tipo_amenaza ?? "",
        puntaje: Number(f.puntaje),
        nivel,
        componentes: { A: Number(c.A), VF: Number(c.VF), VS: Number(c.VS), E: Number(c.E) },
        banderas: [...banderas].sort(),
        personas: f.num_personas ?? numero(f.datos.num_personas) ?? 0,
        menores5: numero(f.datos.menores_5) ?? 0,
        adultosMayores: numero(f.datos.adultos_mayores) ?? 0,
        personasDiscapacidad: numero(f.datos.personas_discapacidad) ?? 0,
        hogares: Number(h?.hogares ?? 0),
        hogaresAceptanNotificaciones: Number(h?.aceptan ?? 0),
        distanciaCauceM: numero(f.datos.distancia_cauce_m),
        distanciaVegetacionM: numero(f.datos.distancia_vegetacion_m),
        pendientePct: numero(f.datos.pendiente_terreno_pct),
        eventosPrevios: numero(f.datos.eventos_previos) ?? 0,
        tipoOcupacion: texto(f.datos.tipo_ocupacion),
        estadoEstructural: texto(f.datos.estado_estructural),
      };
    });

    const { w1, w2 } = PESOS_OFICIAL_1;
    const perfil: PerfilRiesgo = {
      methodId,
      w1,
      w2,
      rRef: derivarRRef(inmuebles, w1, w2),
      cortes: { ...CORTES_OFICIAL_1 },
    };
    return { ingestaId, perfil, inmuebles };
  }
}
