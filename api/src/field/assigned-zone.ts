import { ForbiddenException } from "@nestjs/common";
import type { Pool } from "pg";

export async function findAssignedZone(pool: Pool, userId: string): Promise<string | null> {
  const { rows: [assignment] } = await pool.query<{ zone_id: string }>(
    "SELECT zone_id FROM field_assignment WHERE user_id=$1 AND deleted_at IS NULL", [userId],
  );
  return assignment?.zone_id ?? null;
}

export async function zoneForFieldUser(pool: Pool, user: { id: string; role?: string | string[] }): Promise<string | null> {
  const roles = Array.isArray(user.role) ? user.role : user.role?.split(",").map((role) => role.trim()) ?? [];
  if (!roles.includes("field") && !roles.includes("campo")) return null;
  const zone = await findAssignedZone(pool, user.id);
  if (!zone) throw new ForbiddenException("La cuenta de campo no tiene zona asignada");
  return zone;
}
