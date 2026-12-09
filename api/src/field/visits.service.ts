import { randomUUID } from "node:crypto";
import {
  BadRequestException, ConflictException, ForbiddenException, Inject, Injectable, NotFoundException, ServiceUnavailableException,
} from "@nestjs/common";
import type { Pool, PoolClient } from "pg";
import { PG_POOL } from "../db/db.module.js";
import type { RiskLevel } from "../plan/types.js";
import { distanceMeters, isLocationMismatch } from "./geo.js";
import { sanitizeImage } from "./image.js";

export const STRUCTURAL_STATES = ["good", "fair", "poor", "unknown"] as const;
export type StructuralState = (typeof STRUCTURAL_STATES)[number];
export const MAX_PHOTOS_PER_VISIT = 3;
/** A visit captured offline can be synced up to this long after it happened. */
export const MAX_VISIT_AGE_MS = 7 * 24 * 3600 * 1000;
const CLOCK_SKEW_MS = 5 * 60 * 1000;

export interface Actor {
  id: string;
  role: string;
}

export interface NewVisitInput {
  propertyId: string;
  notes?: string;
  observedStructuralState?: StructuralState;
  lat: number;
  lon: number;
  accuracyM?: number;
  visitedAt?: Date;
}

export type VisitReason = "Inmueble en nivel crítico" | "Construcción 2026 sin visita técnica" | "Dato imputado en nivel alto";

/** Contract `Visit` plus the fields of a recorded visit (visitedAt, location check, photos). */
export interface Visit {
  id: string;
  propertyId: string;
  status: "pending" | "done";
  priority: number;
  reason: string;
  level?: RiskLevel;
  neighborhood?: string;
  approxAddress?: string;
  lon?: number;
  lat?: number;
  zoneId?: string;
  visitedAt?: string;
  visitedBy?: string;
  notes?: string;
  observedStructuralState?: StructuralState;
  capturedLat?: number;
  capturedLon?: number;
  accuracyM?: number;
  distanceToPropertyM?: number;
  locationMismatch?: boolean;
  photoIds?: string[];
}

const FIELD_ROLES = new Set(["field", "campo"]);
const isField = (a: Actor) => FIELD_ROLES.has(a.role);
const METHOD_ID = () => process.env.RISK_METHOD_ID ?? "OFICIAL-1";

function invalid(message: string, details?: Record<string, unknown>) {
  return new BadRequestException({ code: "VALIDATION_ERROR", message, ...(details ? { details } : {}) });
}

function finite(v: unknown, field: string, min: number, max: number): number {
  if (typeof v !== "number" || !Number.isFinite(v) || v < min || v > max) throw invalid(`${field} debe ser un número entre ${min} y ${max}`);
  return v;
}

/** Validates the body of `POST /visits`. Location is required: a field visit without position cannot be verified. */
export function parseNewVisit(body: unknown, now = new Date()): NewVisitInput {
  if (typeof body !== "object" || body === null || Array.isArray(body)) throw invalid("Cuerpo de la visita inválido");
  const b = body as Record<string, unknown>;
  if (typeof b.propertyId !== "string" || !/^[A-Za-z0-9_-]{1,40}$/.test(b.propertyId)) throw invalid("propertyId inválido");
  if (b.notes !== undefined && (typeof b.notes !== "string" || b.notes.length > 2000)) throw invalid("notes debe ser texto de máximo 2000 caracteres");
  if (b.observedStructuralState !== undefined && !STRUCTURAL_STATES.includes(b.observedStructuralState as StructuralState)) {
    throw invalid(`observedStructuralState debe ser uno de: ${STRUCTURAL_STATES.join(", ")}`);
  }
  if (b.lat === undefined || b.lon === undefined) {
    throw invalid("La ubicación es obligatoria: active el GPS del dispositivo y vuelva a intentarlo", { field: "lat" });
  }
  const input: NewVisitInput = {
    propertyId: b.propertyId,
    notes: typeof b.notes === "string" && b.notes.trim() ? b.notes.trim() : undefined,
    observedStructuralState: b.observedStructuralState as StructuralState | undefined,
    lat: finite(b.lat, "lat", -90, 90),
    lon: finite(b.lon, "lon", -180, 180),
    accuracyM: b.accuracyM === undefined || b.accuracyM === null ? undefined : finite(b.accuracyM, "accuracyM", 0, 100_000),
  };
  if (b.visitedAt !== undefined) {
    const d = typeof b.visitedAt === "string" ? new Date(b.visitedAt) : new Date(NaN);
    if (Number.isNaN(d.getTime())) throw invalid("visitedAt debe ser una fecha ISO 8601");
    if (d.getTime() > now.getTime() + CLOCK_SKEW_MS) throw invalid("visitedAt no puede estar en el futuro");
    if (d.getTime() < now.getTime() - MAX_VISIT_AGE_MS) throw invalid("visitedAt tiene más de 7 días: registre la visita de nuevo");
    input.visitedAt = d;
  }
  return input;
}

interface CandidateRow {
  property_id: string;
  zone_id: string | null;
  neighborhood: string | null;
  approx_address: string | null;
  latitude: number | null;
  longitude: number | null;
  level: RiskLevel | null;
  rank: number | null;
  new_construction_unvisited: boolean;
  is_imputed: boolean;
}

interface VisitRow extends CandidateRow {
  id: string;
  visited_by: string;
  visited_at: Date;
  notes: string | null;
  observed_structural_state: StructuralState | null;
  captured_lat: number | null;
  captured_lon: number | null;
  accuracy_m: number | null;
  distance_to_property_m: number | null;
  photo_ids: string[] | null;
}

export function visitReason(r: Pick<CandidateRow, "level" | "new_construction_unvisited" | "is_imputed">): VisitReason | null {
  if (r.level === "critical") return "Inmueble en nivel crítico";
  if (r.new_construction_unvisited) return "Construcción 2026 sin visita técnica";
  if (r.is_imputed && r.level === "high") return "Dato imputado en nivel alto";
  return null;
}

const opt = <T>(v: T | null | undefined): T | undefined => (v === null ? undefined : v);

function base(r: CandidateRow) {
  return {
    propertyId: r.property_id, level: opt(r.level), neighborhood: opt(r.neighborhood), approxAddress: opt(r.approx_address),
    lat: opt(r.latitude), lon: opt(r.longitude), zoneId: opt(r.zone_id),
  };
}

function toDoneVisit(r: VisitRow): Visit {
  return {
    id: r.id, status: "done", priority: r.rank ?? 0, reason: visitReason(r) ?? "Visita registrada", ...base(r),
    visitedAt: r.visited_at.toISOString(), visitedBy: r.visited_by, notes: opt(r.notes),
    observedStructuralState: opt(r.observed_structural_state), capturedLat: opt(r.captured_lat), capturedLon: opt(r.captured_lon),
    accuracyM: opt(r.accuracy_m), distanceToPropertyM: r.distance_to_property_m === null ? undefined : Math.round(r.distance_to_property_m),
    locationMismatch: isLocationMismatch(r.distance_to_property_m, r.accuracy_m), photoIds: r.photo_ids ?? [],
  };
}

const PROPERTY_COLUMNS = `p.property_id, p.zone_id, p.neighborhood, p.data->>'direccion_aprox' AS approx_address,
  p.latitude, p.longitude, r.level, r.rank, p.new_construction_unvisited, p.is_imputed`;

@Injectable()
export class VisitsService {
  constructor(@Inject(PG_POOL) private readonly pool: Pool) {}

  private async publishedIngestion(c: Pool | PoolClient = this.pool): Promise<string> {
    const { rows: [e] } = await c.query<{ id: string }>(
      "SELECT id FROM ingestion WHERE status='published' AND deleted_at IS NULL LIMIT 1");
    if (!e) throw new ConflictException({ code: "NO_PUBLISHED_EDITION", message: "No hay una edición de datos publicada." });
    return e.id;
  }

  /** Zone a field user works; admin and planner see every zone (null). */
  async scopeZone(actor: Actor, c: Pool | PoolClient = this.pool): Promise<string | null> {
    if (!isField(actor)) return null;
    const { rows: [a] } = await c.query<{ zone_id: string }>(
      "SELECT zone_id FROM field_assignment WHERE user_id=$1 AND deleted_at IS NULL", [actor.id]);
    if (!a) {
      throw new ConflictException({ code: "FIELD_ZONE_NOT_ASSIGNED", message: "Aún no tiene una zona asignada. Pida a planeación que le asigne una." });
    }
    return a.zone_id;
  }

  /** `listVisits`: pending visits (by risk priority) and recorded visits of the scope. */
  async list(actor: Actor, filters: { status?: "pending" | "done"; zoneId?: string } = {}): Promise<Visit[]> {
    const ingestionId = await this.publishedIngestion();
    const scope = await this.scopeZone(actor);
    const zone = scope ?? filters.zoneId ?? null;
    const out: Visit[] = [];
    if (filters.status !== "done") {
      const { rows } = await this.pool.query<CandidateRow>(
        `SELECT ${PROPERTY_COLUMNS}
           FROM property p
           LEFT JOIN risk_result r ON r.ingestion_id=p.ingestion_id AND r.property_id=p.property_id
            AND r.method_id=$2 AND r.deleted_at IS NULL
          WHERE p.ingestion_id=$1 AND p.deleted_at IS NULL AND ($3::text IS NULL OR p.zone_id=$3)
            AND (r.level='critical' OR p.new_construction_unvisited OR (p.is_imputed AND r.level='high'))
            AND NOT EXISTS (SELECT 1 FROM field_visit v WHERE v.ingestion_id=p.ingestion_id
                              AND v.property_id=p.property_id AND v.deleted_at IS NULL)
          ORDER BY r.rank NULLS LAST, p.property_id`,
        [ingestionId, METHOD_ID(), zone]);
      rows.forEach((r, i) => out.push({ id: `pending:${r.property_id}`, status: "pending", priority: r.rank ?? i + 1,
        reason: visitReason(r) ?? "Visita priorizada", ...base(r) }));
    }
    if (filters.status !== "pending") {
      const { rows } = await this.pool.query<VisitRow>(
        `SELECT v.id, v.visited_by, v.visited_at, v.notes, v.observed_structural_state, v.latitude AS captured_lat,
                v.longitude AS captured_lon, v.accuracy_m, v.distance_to_property_m, ${PROPERTY_COLUMNS},
                (SELECT array_agg(f.id::text ORDER BY f.created_at) FROM field_visit_photo f
                  WHERE f.visit_id=v.id AND f.deleted_at IS NULL) AS photo_ids
           FROM field_visit v
           JOIN property p ON p.ingestion_id=v.ingestion_id AND p.property_id=v.property_id
           LEFT JOIN risk_result r ON r.ingestion_id=p.ingestion_id AND r.property_id=p.property_id
            AND r.method_id=$2 AND r.deleted_at IS NULL
          WHERE v.ingestion_id=$1 AND v.deleted_at IS NULL AND ($3::text IS NULL OR v.zone_id=$3)
          ORDER BY v.visited_at DESC, v.id`,
        [ingestionId, METHOD_ID(), zone]);
      out.push(...rows.map(toDoneVisit));
    }
    return out;
  }

  async get(actor: Actor, visitId: string): Promise<Visit> {
    const visit = (await this.list(actor, { status: "done" })).find((v) => v.id === visitId);
    if (!visit) throw new NotFoundException({ code: "NOT_FOUND", message: "Visita no encontrada" });
    return visit;
  }

  /** `createVisit` (field): the property must be in the published edition and in the user's zone. */
  async create(actor: Actor, input: NewVisitInput): Promise<Visit> {
    const client = await this.pool.connect();
    let id: string;
    try {
      await client.query("BEGIN");
      const ingestionId = await this.publishedIngestion(client);
      const zone = await this.scopeZone(actor, client);
      const { rows: [p] } = await client.query<{ zone_id: string | null; latitude: number | null; longitude: number | null }>(
        "SELECT zone_id, latitude, longitude FROM property WHERE ingestion_id=$1 AND property_id=$2 AND deleted_at IS NULL",
        [ingestionId, input.propertyId]);
      if (!p) throw new NotFoundException({ code: "NOT_FOUND", message: `El inmueble ${input.propertyId} no está en la edición vigente` });
      if (zone !== null && p.zone_id !== zone) {
        throw new ForbiddenException({ code: "FORBIDDEN", message: "El inmueble no pertenece a su zona asignada" });
      }
      const distance = p.latitude === null || p.longitude === null ? null
        : distanceMeters({ lat: input.lat, lon: input.lon }, { lat: p.latitude, lon: p.longitude });
      id = randomUUID();
      await client.query(
        `INSERT INTO field_visit (id, ingestion_id, property_id, zone_id, visited_by, visited_at, notes,
           observed_structural_state, latitude, longitude, accuracy_m, distance_to_property_m)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
        [id, ingestionId, input.propertyId, p.zone_id, actor.id, input.visitedAt ?? new Date(), input.notes ?? null,
          input.observedStructuralState ?? null, input.lat, input.lon, input.accuracyM ?? null, distance]);
      await client.query("COMMIT");
    } catch (e) {
      await client.query("ROLLBACK").catch(() => undefined);
      throw e;
    } finally {
      client.release();
    }
    return this.get(actor, id);
  }

  private async visitForWrite(c: PoolClient, actor: Actor, visitId: string) {
    const { rows: [v] } = await c.query<{ visited_by: string; zone_id: string | null }>(
      "SELECT visited_by, zone_id FROM field_visit WHERE id=$1 AND deleted_at IS NULL FOR UPDATE", [visitId]);
    if (!v) throw new NotFoundException({ code: "NOT_FOUND", message: "Visita no encontrada" });
    return v;
  }

  /** Adds a photo to a visit (only the field user who recorded it); EXIF and other metadata are removed. */
  async addPhoto(actor: Actor, visitId: string, file: Buffer): Promise<{ id: string; visitId: string; mimeType: string; sizeBytes: number }> {
    const { mime, content } = sanitizeImage(file);
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      const v = await this.visitForWrite(client, actor, visitId);
      if (v.visited_by !== actor.id) throw new ForbiddenException({ code: "FORBIDDEN", message: "Solo quien registró la visita puede agregar fotos" });
      const { rows: [{ n }] } = await client.query<{ n: number }>(
        "SELECT count(*)::int AS n FROM field_visit_photo WHERE visit_id=$1 AND deleted_at IS NULL", [visitId]);
      if (n >= MAX_PHOTOS_PER_VISIT) throw new ConflictException({ code: "CONFLICT", message: `Máximo ${MAX_PHOTOS_PER_VISIT} fotos por visita` });
      const id = randomUUID();
      await client.query(
        `INSERT INTO field_visit_photo (id, visit_id, mime_type, size_bytes, sha256, content, uploaded_by)
         VALUES ($1,$2,$3,$4,encode(sha256($5),'hex'),$5,$6)`,
        [id, visitId, mime, content.length, content, actor.id]);
      await client.query("COMMIT");
      return { id, visitId, mimeType: mime, sizeBytes: content.length };
    } catch (e) {
      await client.query("ROLLBACK").catch(() => undefined);
      throw e;
    } finally {
      client.release();
    }
  }

  async getPhoto(actor: Actor, visitId: string, photoId: string): Promise<{ mimeType: string; content: Buffer }> {
    const zone = await this.scopeZone(actor);
    const { rows: [f] } = await this.pool.query<{ mime_type: string; content: Buffer }>(
      `SELECT f.mime_type, f.content FROM field_visit_photo f JOIN field_visit v ON v.id=f.visit_id AND v.deleted_at IS NULL
        WHERE f.id=$1 AND f.visit_id=$2 AND f.deleted_at IS NULL AND ($3::text IS NULL OR v.zone_id=$3)`,
      [photoId, visitId, zone]);
    if (!f) throw new NotFoundException({ code: "NOT_FOUND", message: "Foto no encontrada" });
    return { mimeType: f.mime_type, content: f.content };
  }

  /** Soft delete (D-030) of a visit and its photos: by its author or a planner. The property goes back to pending. */
  async deactivate(actor: Actor, visitId: string): Promise<{ id: string; deactivated: true }> {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      const v = await this.visitForWrite(client, actor, visitId);
      const planner = actor.role === "planner" || actor.role === "planificador";
      if (!planner && v.visited_by !== actor.id) {
        throw new ForbiddenException({ code: "FORBIDDEN", message: "Solo quien registró la visita o planeación pueden anularla" });
      }
      await client.query("UPDATE field_visit SET deleted_at=now(), deactivated_by=$2 WHERE id=$1", [visitId, actor.id]);
      await client.query("UPDATE field_visit_photo SET deleted_at=now(), deactivated_by=$2 WHERE visit_id=$1 AND deleted_at IS NULL",
        [visitId, actor.id]);
      await client.query("COMMIT");
      return { id: visitId, deactivated: true };
    } catch (e) {
      await client.query("ROLLBACK").catch(() => undefined);
      throw e;
    } finally {
      client.release();
    }
  }

  /** `assignFieldZone` (planner): one active zone per field user; reassigning soft-deletes the previous one. */
  async assignZone(actor: Actor, userId: string, zoneId: unknown) {
    if (typeof zoneId !== "string" || !/^[A-Za-z0-9_-]{1,40}$/.test(zoneId)) throw invalid("zoneId inválido");
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      const { rows: [u] } = await client.query<{ id: string; email: string; role: string | null; banned: boolean | null }>(
        `SELECT id, email, role, banned FROM "user" WHERE id=$1`, [userId]);
      if (!u || u.banned) throw new NotFoundException({ code: "NOT_FOUND", message: "Usuario no encontrado o desactivado" });
      if (!FIELD_ROLES.has(u.role ?? "")) throw invalid("Solo se asignan zonas a usuarios con rol de campo");
      const ingestionId = await this.publishedIngestion(client);
      const { rowCount } = await client.query(
        "SELECT 1 FROM property WHERE ingestion_id=$1 AND zone_id=$2 AND deleted_at IS NULL LIMIT 1", [ingestionId, zoneId]);
      if (!rowCount) throw new NotFoundException({ code: "NOT_FOUND", message: `La zona ${zoneId} no existe en la edición vigente` });
      await client.query("UPDATE field_assignment SET deleted_at=now(), deactivated_by=$2 WHERE user_id=$1 AND deleted_at IS NULL",
        [userId, actor.id]);
      await client.query("INSERT INTO field_assignment (user_id, zone_id, assigned_by) VALUES ($1,$2,$3)", [userId, zoneId, actor.id]);
      await client.query("COMMIT");
      return { id: u.id, email: u.email, role: "field" as const, zoneId };
    } catch (e) {
      await client.query("ROLLBACK").catch(() => undefined);
      throw e;
    } finally {
      client.release();
    }
  }

  /** Field users and their zone (planner and admin). */
  async assignments() {
    const { rows } = await this.pool.query<{ id: string; email: string; name: string | null; zone_id: string | null }>(
      `SELECT u.id, u.email, u.name, a.zone_id FROM "user" u
         LEFT JOIN field_assignment a ON a.user_id=u.id AND a.deleted_at IS NULL
        WHERE u.role IN ('field','campo') AND coalesce(u.banned,false)=false ORDER BY u.email`);
    return rows.map((r) => ({ id: r.id, email: r.email, name: r.name, zoneId: r.zone_id }));
  }

  /** The caller's own assignment (field). */
  async myAssignment(actor: Actor) {
    try {
      return { zoneId: await this.scopeZone(actor) };
    } catch (e) {
      if (e instanceof ConflictException) return { zoneId: null };
      if ((e as { code?: string }).code === "42P01") throw new ServiceUnavailableException("Migración 008 pendiente");
      throw e;
    }
  }
}
