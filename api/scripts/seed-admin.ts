/**
 * Crea el primer admin a mano (la API también lo hace al arrancar si ADMIN_EMAIL y ADMIN_PASSWORD están definidos).
 *   ADMIN_EMAIL=... ADMIN_PASSWORD=... npm run seed:admin
 * Es idempotente: si el correo ya existe no hace nada.
 */
import { auth } from "../src/auth/auth.js";
import { ensureAdmin, type AdminContext } from "../src/auth/bootstrap-admin.js";

async function main() {
  if (!process.env.ADMIN_EMAIL || !process.env.ADMIN_PASSWORD) throw new Error("Defina ADMIN_EMAIL y ADMIN_PASSWORD");
  const result = await ensureAdmin(() => auth.$context as unknown as Promise<AdminContext>);
  console.log(result === "created" ? "Admin creado:" : "El admin ya existe:", process.env.ADMIN_EMAIL);
}

main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });
