/** Crea/actualiza las tablas de Better Auth (usuarios, sesiones, cuentas...). */
import { getMigrations } from "better-auth/db/migration";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { Pool } from "pg";
import { auth } from "../src/auth/auth.js";

async function main() {
  const { toBeCreated, toBeAdded, runMigrations } = await getMigrations(auth.options);
  console.log("tablas nuevas:", toBeCreated.map((t) => t.table), "columnas nuevas:", toBeAdded.map((t) => t.table));
  await runMigrations();
  console.log("Better Auth: migración completa");
  const dir = join(process.cwd(), "sql");
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  for (const f of readdirSync(dir).filter((n) => n.endsWith(".sql")).sort()) {
    await pool.query(readFileSync(join(dir, f), "utf8"));
    console.log("SQL aplicado:", f);
  }
  await pool.end();
}

main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });
