import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { NestFactory } from "@nestjs/core";
import type { Pool } from "pg";
import { AppModule } from "../src/app.module.js";
import { auth } from "../src/auth/auth.js";
import { PG_POOL } from "../src/db/db.module.js";
import { IngestionsService } from "../src/ingestions/ingestions.service.js";
import { RiskService } from "../src/risk/risk.service.js";

async function seedDemo() {
  const { ADMIN_EMAIL: email, ADMIN_PASSWORD: password, DEMO_SAMPLE_DIR: sampleDir } = process.env;
  if (process.env.APP_MODE !== "simulation" || !email || !password || !sampleDir) {
    throw new Error("Demo seeding requires simulation mode, admin credentials and a sample directory.");
  }

  const app = await NestFactory.createApplicationContext(AppModule, { logger: ["warn", "error"] });
  const pool = app.get<Pool>(PG_POOL);
  try {
    const guard = await pool.connect();
    try {
      await guard.query("SELECT pg_advisory_lock(hashtext('previa.demo.seed'))");
      const { internalAdapter } = await auth.$context;
      const existing = await internalAdapter.findUserByEmail(email);
      const admin = existing?.user ?? (await auth.api.createUser({
        body: { email, password, name: "Demo administrator", role: "admin" },
      })).user;
      const { rows: [account] } = await guard.query<{ role: string }>('SELECT role FROM "user" WHERE id=$1', [admin.id]);
      if (account?.role !== "admin") throw new Error("The demo email is already assigned to a non-admin account.");

      const ingestions = app.get(IngestionsService);
      const editions = await ingestions.list();
      const published = editions.find((edition) => edition.status === "published");
      if (published) {
        if (published.createdBy === admin.id && !published.riskSummary) {
          await app.get(RiskService).computeIngestion(published.id);
        }
        console.log("An edition is already published; keeping it.");
        return;
      }

      let pending = editions.find((edition) => edition.status === "in_review" && edition.createdBy === admin.id);
      if (!pending) {
        const [properties, households, zones] = await Promise.all([
          readFile(join(sampleDir, "inmuebles.csv")),
          readFile(join(sampleDir, "hogares.csv")),
          readFile(join(sampleDir, "zonas_amenaza.geojson")),
        ]);
        pending = await ingestions.create(admin.id, { properties, households, zones });
      }

      const result = await ingestions.publish(pending.id, admin.id, true);
      if (result.risk?.status !== "computed") throw new Error("The demo edition was published but risk computation failed.");
      console.log("Demo edition published with calculated risk.");
    } finally {
      // Destroy the connection so the session-level lock is always released.
      guard.release(true);
    }
  } finally {
    await app.close();
    await pool.end();
  }
}

seedDemo().then(() => process.exit(0)).catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Demo setup failed.");
  process.exit(1);
});
