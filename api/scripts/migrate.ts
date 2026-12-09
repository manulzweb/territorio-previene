/**
 * Database migrations: Better Auth tables first, then the versioned SQL files in `sql/` (NNN_name.sql) in order.
 * Each SQL file runs once, inside a transaction, and is recorded in `schema_migration` with its checksum.
 * A file that changed after being applied is reported (not re-run): add a new NNN file instead.
 * The SQL files are idempotent, so databases created before this table existed are adopted safely.
 */
import { getMigrations } from "better-auth/db/migration";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { Pool } from "pg";
import { auth } from "../src/auth/auth.js";

const FILE = /^(\d{3})_[a-z0-9_]+\.sql$/;

async function main() {
  const { toBeCreated, toBeAdded, runMigrations } = await getMigrations(auth.options);
  console.log("Better Auth tables to create:", toBeCreated.map((t) => t.table), "columns to add:", toBeAdded.map((t) => t.table));
  await runMigrations();
  console.log("Better Auth: up to date");

  const dir = join(process.cwd(), "sql");
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  try {
    await pool.query(`CREATE TABLE IF NOT EXISTS schema_migration (
      version text PRIMARY KEY, name text NOT NULL, checksum char(64) NOT NULL, applied_at timestamptz NOT NULL DEFAULT now())`);
    const applied = new Map((await pool.query<{ version: string; checksum: string }>("SELECT version, checksum FROM schema_migration")).rows
      .map((r) => [r.version, r.checksum]));
    const files = readdirSync(dir).filter((n) => n.endsWith(".sql")).sort();
    for (const name of files) {
      const m = FILE.exec(name);
      if (!m) throw new Error(`Invalid migration file name: ${name} (expected NNN_snake_case.sql)`);
      const version = m[1];
      const sql = readFileSync(join(dir, name), "utf8");
      const checksum = createHash("sha256").update(sql).digest("hex");
      const previous = applied.get(version);
      if (previous) {
        if (previous !== checksum) console.warn(`WARNING: ${name} changed after it was applied; add a new migration instead`);
        continue;
      }
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        await client.query(sql);
        await client.query("INSERT INTO schema_migration (version, name, checksum) VALUES ($1, $2, $3)", [version, name, checksum]);
        await client.query("COMMIT");
        console.log("SQL applied:", name);
      } catch (e) {
        await client.query("ROLLBACK").catch(() => undefined);
        throw new Error(`Migration ${name} failed: ${(e as Error).message}`);
      } finally {
        client.release();
      }
    }
  } finally {
    await pool.end();
  }
}

main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });
