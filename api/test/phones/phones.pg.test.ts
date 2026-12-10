import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Pool } from "pg";
import { ConsentService } from "../../src/consent/consent.service.js";
import { PgMessageStore } from "../../src/messaging/pg-message.store.js";
import { PgPhoneStore } from "../../src/phones/pg-phone.store.js";
import { PhonesService } from "../../src/phones/phones.service.js";

/** Needs a throwaway, empty Postgres already migrated with `npm run auth:migrate` (PHONE_PG_URL). Skipped otherwise. */
const pgUrl = process.env.PHONE_PG_URL;
const ED = "44444444-4444-4444-4444-444444444444";

describe.skipIf(!pgUrl)("family phone with Postgres", () => {
  let pool: Pool;
  beforeAll(async () => {
    pool = new Pool({ connectionString: pgUrl });
    const { rows: [state] } = await pool.query("SELECT count(*)::int AS n FROM family_phone");
    if (state.n !== 0) throw new Error("PHONE_PG_URL debe apuntar a una base desechable");
    await pool.query("INSERT INTO ingestion (id, status, created_by) VALUES ($1,'published','t')", [ED]);
    await pool.query(`INSERT INTO zone_feature (ingestion_id, zone_id, geometry_type, feature) VALUES ($1,'ZD-77','Polygon',$2)`,
      [ED, { type: "Feature", properties: { zoneId: "ZD-77", zoneName: "Loma Azul" }, geometry: null }]);
    await pool.query(`INSERT INTO property (ingestion_id, property_id, zone_id, hazard_level, data) VALUES ($1,'P7','ZD-77','Alta','{}')`, [ED]);
    await pool.query(`INSERT INTO household (ingestion_id, household_id, property_id, accepts_notifications, data)
      VALUES ($1,'H7','P7',true,$2)`, [ED, { canal_contacto_preferido: "SMS", telefono_enmascarado: "314***0000" }]);
    await pool.query(`INSERT INTO "user" (id, name, email, "emailVerified", "createdAt", "updatedAt") VALUES ('u7','Ana','ana7@example.co',true,now(),now())`);
    await pool.query("INSERT INTO family_link (user_id, ingestion_id, household_id) VALUES ('u7',$1,'H7')", [ED]);
  });
  afterAll(async () => { await pool?.end(); });

  it("verifies a number, stores it encrypted and makes only that number reachable for real delivery", async () => {
    const service = new PhonesService(new PgPhoneStore(pool), null);
    const { demoCode } = await service.requestCode("u7", "300 555 1234");
    await expect(service.confirm("u7", demoCode === "999999" ? "000000" : "999999")).rejects.toMatchObject({ status: 400 });
    expect((await service.confirm("u7", demoCode)).phone?.masked).toBe("+57 *** *** 1234");

    const { rows: [row] } = await pool.query("SELECT phone_ciphertext, phone_masked FROM family_phone WHERE household_id='H7'");
    expect(row.phone_ciphertext).not.toContain("3005551234");

    const store = new PgMessageStore(pool, new ConsentService(pool));
    const simulated = await store.zoneAudience("ZD-77", ["sms"]);
    expect(simulated!.candidates[0].recipientMasked).toBe("+57 *** *** 1234");
    const live = await store.zoneAudience("ZD-77", ["sms"], new Set(["sms"]));
    expect(live!.candidates[0]).toMatchObject({ householdId: "H7", recipientMasked: "+57 *** *** 1234" });

    const message = { ingestionId: ED, householdId: "H7", channel: "sms" } as never;
    expect(await store.resolveRecipient(message)).toBe("+573005551234");
    expect(await store.resolveRecipient({ ...(message as object), channel: "email" } as never)).toBe("ana7@example.co");

    await service.remove("u7");
    expect(await store.resolveRecipient(message)).toBeNull();
    expect((await store.zoneAudience("ZD-77", ["sms"], new Set(["sms"])))!.candidates[0].recipientMasked).toBeNull();
  });

  it("applies delivery callbacks without downgrading a delivered message", async () => {
    const store = new PgMessageStore(pool, new ConsentService(pool));
    const d = "55555555-5555-5555-5555-555555555555", m = "66666666-6666-6666-6666-666666666666";
    await pool.query(`INSERT INTO message_dispatch (id, ingestion_id, zone_id, zone_name, channels, requested_by, simulated, households_total, messages_queued, skipped_without_consent)
      VALUES ($1,$2,'ZD-77','Loma Azul','{sms}','a',false,1,1,0)`, [d, ED]);
    await pool.query(`INSERT INTO outbound_message (id, dispatch_id, ingestion_id, household_id, property_id, zone_id, zone_name, channel,
      risk_level, priority, template_id, template_version, body_text, status, simulated, provider_message_id)
      VALUES ($1,$2,$3,'H7','P7','ZD-77','Loma Azul','sms','high',2,'t','v','b','sent',false,'SMdelivery')`, [m, d, ED]);
    expect(await store.applyDeliveryStatus("SMunknown", "delivered", null)).toBe(false);
    expect(await store.applyDeliveryStatus("SMdelivery", "delivered", null)).toBe(true);
    await store.applyDeliveryStatus("SMdelivery", "sent", null); // late, out of order
    const { rows: [after] } = await pool.query("SELECT status, delivery_status, delivered_at FROM outbound_message WHERE id=$1", [m]);
    expect(after).toMatchObject({ status: "sent", delivery_status: "delivered" });
    expect(after.delivered_at).not.toBeNull();
    expect((await store.stats()).delivered).toBe(1);

    await pool.query("UPDATE outbound_message SET delivered_at=NULL, delivery_status=NULL WHERE id=$1", [m]);
    await store.applyDeliveryStatus("SMdelivery", "undelivered", "30003");
    const { rows: [failed] } = await pool.query("SELECT status, last_error FROM outbound_message WHERE id=$1", [m]);
    expect(failed).toEqual({ status: "failed", last_error: "twilio_30003" });
  });
});
