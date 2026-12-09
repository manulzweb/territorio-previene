import { Controller, Get, Inject } from "@nestjs/common";
import { AllowAnonymous } from "@thallesp/nestjs-better-auth";
import type { Pool } from "pg";
import { PG_POOL } from "./db/db.module.js";

@Controller("api")
export class HealthController {
  constructor(@Inject(PG_POOL) private readonly pool: Pool) {}

  @AllowAnonymous()
  @Get("health")
  health() {
    return { status: "ok", mode: process.env.APP_MODE ?? "simulation" };
  }

  @AllowAnonymous()
  @Get("config")
  async config() {
    const { rows: [current] } = await this.pool.query<{ id: string }>(
      "SELECT id FROM ingestion WHERE status='published' AND deleted_at IS NULL",
    );
    return { appMode: process.env.APP_MODE === "production" ? "production" : "simulation",
      publishedIngestionId: current?.id ?? null, methodId: process.env.RISK_METHOD_ID ?? "OFICIAL-1" };
  }
}
