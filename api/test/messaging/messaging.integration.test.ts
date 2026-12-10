import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ConsentService } from "../../src/consent/consent.service.js";
import { BullMqMessageQueue } from "../../src/messaging/bullmq.queue.js";
import { MessagesService } from "../../src/messaging/messages.service.js";
import { PgMessageStore } from "../../src/messaging/pg-message.store.js";
import { SimulatedProvider } from "../../src/messaging/providers.js";

/**
 * End to end against a throwaway Postgres already migrated with `npm run auth:migrate` (MESSAGE_PG_URL)
 * and a throwaway Redis (MESSAGE_REDIS_URL). Skipped when either is missing.
 */
const pgUrl = process.env.MESSAGE_PG_URL;
const redisUrl = process.env.MESSAGE_REDIS_URL;
const ED = "33333333-3333-3333-3333-333333333333";

describe.skipIf(!pgUrl || !redisUrl)("messaging with Postgres and BullMQ", () => {
  let pool: Pool;
  let queue: BullMqMessageQueue;
  let service: MessagesService;
  let provider: SimulatedProvider;
  let failNext = 0;

  beforeAll(async () => {
    pool = new Pool({ connectionString: pgUrl });
    const { rows: [state] } = await pool.query("SELECT count(*)::int AS n FROM outbound_message");
    if (state.n !== 0) throw new Error("MESSAGE_PG_URL debe apuntar a una base desechable y vacía");
    await pool.query("INSERT INTO ingestion (id, status, created_by) VALUES ($1,'published','t')", [ED]);
    await pool.query(`INSERT INTO zone_feature (ingestion_id, zone_id, geometry_type, feature) VALUES ($1,'ZD-09','Polygon',$2)`,
      [ED, { type: "Feature", properties: { zoneId: "ZD-09", zoneName: "Loma Verde" }, geometry: null }]);
    for (const [id, hazard] of [["P1", "Alta"], ["P2", "Baja"], ["P3", "Media"]]) {
      await pool.query(`INSERT INTO property (ingestion_id, property_id, zone_id, hazard_level, data) VALUES ($1,$2,'ZD-09',$3,'{}')`,
        [ED, id, hazard]);
    }
    await pool.query(`INSERT INTO risk_calibration (ingestion_id, method_id, revision, property_count, r_ref, e_ref,
      max_zone_events, profile, calibration) VALUES ($1,'OFICIAL-1','r1',3,1,1,1,'{}','{}')`, [ED]);
    await pool.query(`INSERT INTO risk_result (ingestion_id, method_id, property_id, revision, score, unclipped_score,
      raw_score, reference_score, level, rank, components, contributions, flags)
      VALUES ($1,'OFICIAL-1','P1','r1',95,95,1,1,'critical',1,'{}','[]','[]')`, [ED]);
    const household = (id: string, property: string, accepts: boolean, channel: string) => pool.query(
      `INSERT INTO household (ingestion_id, household_id, property_id, accepts_notifications, data) VALUES ($1,$2,$3,$4,$5)`,
      [ED, id, property, accepts, { canal_contacto_preferido: channel, telefono_enmascarado: "314***0000" }]);
    await household("H1", "P1", true, "SMS");
    await household("H2", "P2", true, "SMS");
    await household("H3", "P3", false, "SMS");
    await household("H4", "P3", true, "WhatsApp");
    await pool.query(`INSERT INTO "user" (id, name, email, "emailVerified", "createdAt", "updatedAt")
      VALUES ('u1','Ana','ana@example.co',true,now(),now())`);
    await pool.query("INSERT INTO family_link (user_id, ingestion_id, household_id) VALUES ('u1',$1,'H1')", [ED]);
    await pool.query("INSERT INTO family_consent (ingestion_id, household_id, channel, accepted) VALUES ($1,'H1','email',true)", [ED]);

    provider = new SimulatedProvider(1, () => (failNext-- > 0 ? 0 : 1));
    queue = new BullMqMessageQueue(redisUrl!, { attempts: 3, backoffMs: 50, ratePerMinute: 600, concurrency: 2 },
      `outbound-messages-test-${Date.now()}`);
    service = new MessagesService(new PgMessageStore(pool, new ConsentService(pool)), queue, provider);
  });

  afterAll(async () => {
    await queue?.close();
    await pool?.end();
  });

  const waitFor = async (check: () => Promise<boolean>, ms = 15_000) => {
    const until = Date.now() + ms;
    while (!(await check())) {
      if (Date.now() > until) throw new Error("timeout");
      await new Promise((r) => setTimeout(r, 50));
    }
  };

  it("dispatches with consent, priority and retries through Redis", async () => {
    failNext = 1; // first attempt of the first job fails, the retry succeeds
    const dispatch = await service.dispatch({ zoneId: "ZD-09", channels: ["sms", "email"] }, "admin-1");
    // ConsentService decides: H1 sms (imported from the census) + email (explicit), H2 sms (imported),
    // H3 refused notifications, H4 prefers WhatsApp.
    expect(dispatch).toMatchObject({ zoneName: "Loma Verde", householdsTotal: 4 });
    const { rows } = await pool.query("SELECT household_id, channel, risk_level, priority, recipient_masked FROM outbound_message ORDER BY priority, household_id, channel");
    expect(rows).toEqual([
      { household_id: "H1", channel: "email", risk_level: "critical", priority: 1, recipient_masked: "a***@example.co" },
      { household_id: "H1", channel: "sms", risk_level: "critical", priority: 1, recipient_masked: "314***0000" },
      { household_id: "H2", channel: "sms", risk_level: "low", priority: 4, recipient_masked: "314***0000" },
    ]);
    expect(dispatch.skippedWithoutConsent).toBe(5);
    service.onModuleInit();
    await waitFor(async () => (await service.dashboard()).totals.sent === 3);
    const dashboard = await service.dashboard();
    expect(dashboard.queue.backend).toBe("bullmq");
    expect(dashboard.byLevel).toMatchObject({ critical: 2, low: 1 });
    const { rows: [retried] } = await pool.query("SELECT max(attempts)::int AS attempts FROM outbound_message");
    expect(retried.attempts).toBe(2);
    const { rows: audit } = await pool.query("SELECT action FROM audit_log WHERE action='messages_dispatched'");
    expect(audit).toHaveLength(1);
  }, 30_000);

  it("cancels messages whose consent was withdrawn after queuing", async () => {
    await pool.query("UPDATE family_consent SET accepted=false WHERE household_id='H1' AND channel='email'");
    await pool.query("UPDATE family_consent SET accepted=true WHERE household_id='H1' AND channel='email'");
    const dispatch = await service.dispatch({ zoneId: "ZD-09", channels: ["email"] }, "admin-1");
    expect(dispatch.messagesQueued).toBe(1);
    await waitFor(async () => (await service.dashboard()).totals.sent === 4);
    await pool.query("UPDATE family_consent SET accepted=false WHERE household_id='H1' AND channel='email'");
    const store = new PgMessageStore(pool, new ConsentService(pool));
    const [email] = (await store.list({ channel: "email", limit: 1, offset: 0 })).items;
    expect(await store.consentStillValid(email)).toBe(false);
  }, 30_000);
});
