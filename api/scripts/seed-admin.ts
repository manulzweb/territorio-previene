/**
 * Crea el primer admin (no hay registro libre). Uso:
 *   ADMIN_EMAIL=... ADMIN_PASSWORD=... npm run seed:admin
 * Es idempotente: si el correo ya existe no hace nada.
 */
import { auth } from "../src/auth/auth.js";

async function main() {
  const email = process.env.ADMIN_EMAIL;
  const password = process.env.ADMIN_PASSWORD;
  if (!email || !password) throw new Error("Defina ADMIN_EMAIL y ADMIN_PASSWORD");
  const ctx = await auth.$context;
  if (await ctx.internalAdapter.findUserByEmail(email)) {
    console.log("El admin ya existe:", email);
    return;
  }
  const user = await ctx.internalAdapter.createUser({
    email,
    name: process.env.ADMIN_NAME ?? "Administrador",
    emailVerified: true,
    role: "admin",
  }, { method: "admin" });
  await ctx.internalAdapter.linkAccount({
    userId: user.id,
    providerId: "credential",
    accountId: user.id,
    password: await ctx.password.hash(password),
  });
  console.log("Admin creado:", email);
}

main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });
