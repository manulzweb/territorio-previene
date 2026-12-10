/**
 * End-to-end over HTTP for the audit log, field visits, Ley 1581 consent and PDF reports, with the real sample
 * published through the pipeline and the risk engine. Needs a disposable database with every migration applied:
 *   DATABASE_URL=... AUDIT_FIELD_TEST_DB_DISPOSABLE=1 PIPELINE_PYTHON=/path/python npm run build && node --test test/field/audit-reports-field.e2e.cjs
 */
const assert = require("node:assert/strict");
const { readFile, writeFile } = require("node:fs/promises");
const { join } = require("node:path");
const { after, before, test } = require("node:test");
const { NestFactory } = require("@nestjs/core");
const { Pool } = require("pg");
const request = require("supertest");

assert.equal(process.env.AUDIT_FIELD_TEST_DB_DISPOSABLE, "1", "Use a disposable test database with the migrations applied");
process.env.APP_MODE = "simulation";
process.env.PIPELINE_SRC ??= join(__dirname, "../../pipeline/src");
const { AppModule } = require("../../dist/src/app.module.js");
const { auth } = require("../../dist/src/auth/auth.js");

const SAMPLE = process.env.SAMPLE_DIR;
assert.ok(SAMPLE, "Set SAMPLE_DIR to the challenge CSV and GeoJSON files");
const ZONE = "ZI-01";
const db = new Pool({ connectionString: process.env.DATABASE_URL });
const users = {};
const password = "local-test-only-not-reused";
let app;
let http;

const as = (role, method, path) => http[method](`/api${path}`).set("Cookie", users[role].cookie);

before(async () => {
  app = await NestFactory.create(AppModule, { bodyParser: false, logger: false });
  await app.init();
  http = request(app.getHttpServer());
  for (const role of ["admin", "planner", "field", "field2", "family"]) {
    const email = `${role}@example.test`;
    const { user } = await auth.api.createUser({ body: { name: role, email, password, role: role === "field2" ? "field" : role } });
    const login = await http.post("/api/auth/sign-in/email").send({ email, password }).expect(200);
    users[role] = { id: user.id, cookie: login.headers["set-cookie"][0].split(";")[0] };
  }
  const upload = await as("admin", "post", "/ingestions")
    .attach("properties", await readFile(join(SAMPLE, "inmuebles.csv")), "inmuebles.csv")
    .attach("households", await readFile(join(SAMPLE, "hogares.csv")), "hogares.csv")
    .attach("zones", await readFile(join(SAMPLE, "zonas_amenaza.geojson")), "zonas_amenaza.geojson")
    .expect(202);
  const published = await as("admin", "post", `/ingestions/${upload.body.id}/publish`).send({ confirm: true }).expect(200);
  assert.equal(published.body.risk.status, "computed");
}, { timeout: 180_000 });

after(async () => {
  await app?.close();
  if (app) await app.get("PG_POOL").end();
  await db.end();
});

test("audit log records staff actions, is admin-only and append-only", async () => {
  const { body } = await as("admin", "get", "/audit-log?limit=200").expect(200);
  const actions = body.items.map((i) => i.action);
  assert.ok(actions.includes("ingestions.create"), actions.join(","));
  assert.ok(actions.includes("ingestions.publish"));
  assert.ok(actions.includes("auth.sign_in"));
  const publish = body.items.find((i) => i.action === "ingestions.publish");
  assert.equal(publish.actorId, users.admin.id);
  assert.equal(publish.actorRole, "admin");
  assert.equal(publish.entityType, "ingestion");
  assert.equal(publish.outcome, "success");
  assert.equal(publish.details.status, 200);
  assert.equal(publish.details.body, undefined, "request bodies are never stored");
  assert.ok(!body.items.some((i) => i.action === "auth.sign_in" && i.actorId === users.family.id), "family sign-ins are not staff actions");

  const page = await as("admin", "get", "/audit-log?limit=2&action=auth.").expect(200);
  assert.equal(page.body.items.length, 2);
  assert.ok(page.body.items.every((i) => i.action.startsWith("auth.")));
  const next = await as("admin", "get", `/audit-log?limit=2&action=auth.&before=${page.body.nextCursor}`).expect(200);
  assert.ok(next.body.items.every((i) => i.id < page.body.nextCursor));

  await as("admin", "get", "/audit-log?limit=999").expect(400);
  await as("planner", "get", "/audit-log").expect(403);
  await http.get("/api/audit-log").expect(401);
  const csv = await as("admin", "get", "/audit-log.csv").expect(200);
  assert.match(csv.headers["content-type"], /text\/csv/);
  assert.match(csv.text, /^id,createdAt,actorId/);

  await assert.rejects(db.query("UPDATE audit_log SET action='x'"), /append-only/);
  await assert.rejects(db.query("DELETE FROM audit_log"), /append-only/);
});

test("failed staff actions are audited as failures", async () => {
  await as("planner", "post", "/notifications").send({}).expect(400);
  const { body } = await as("admin", "get", "/audit-log?action=notifications.create&outcome=failure").expect(200);
  assert.equal(body.items[0].actorId, users.planner.id);
  assert.equal(body.items[0].details.status, 400);
});

/** Minimal JPEG with an EXIF segment carrying a fake GPS tag. */
function jpegWithExif() {
  const exif = Buffer.from("Exif\0\0GPS-LAT-10.96", "latin1");
  const app1 = Buffer.concat([Buffer.from([0xff, 0xe1]), Buffer.from([0, exif.length + 2]), exif]);
  const sos = Buffer.from([0xff, 0xda, 0x00, 0x08, 0x01, 0x01, 0x00, 0x00, 0x3f, 0x00]);
  return Buffer.concat([Buffer.from([0xff, 0xd8]), app1, sos, Buffer.from([0x12, 0x34, 0x56]), Buffer.from([0xff, 0xd9])]);
}

test("field visits: zone scope, mandatory location, photo without EXIF, soft delete", async () => {
  const notAssigned = await as("field", "get", "/visits").expect(409);
  assert.equal(notAssigned.body.code, "FIELD_ZONE_NOT_ASSIGNED");
  await as("field", "put", `/users/${users.field.id}/zone`).send({ zoneId: ZONE }).expect(403);
  await as("planner", "put", `/users/${users.planner.id}/zone`).send({ zoneId: ZONE }).expect(400);
  await as("planner", "put", `/users/${users.field.id}/zone`).send({ zoneId: "ZZ-99" }).expect(404);
  const assigned = await as("planner", "put", `/users/${users.field.id}/zone`).send({ zoneId: ZONE }).expect(200);
  assert.equal(assigned.body.zoneId, ZONE);
  assert.deepEqual((await as("field", "get", "/field/assignment").expect(200)).body, { zoneId: ZONE });

  const { body: pending } = await as("field", "get", "/visits?status=pending").expect(200);
  assert.ok(pending.length > 0);
  assert.ok(pending.every((v) => v.zoneId === ZONE && v.status === "pending"));
  assert.ok(pending.every((v, i) => i === 0 || pending[i - 1].priority <= v.priority));
  const target = pending[0];
  assert.equal(target.reason, "Inmueble en nivel crítico");

  await as("field", "post", "/visits").send({ propertyId: target.propertyId }).expect(400);
  const { rows: [other] } = await db.query(
    "SELECT property_id FROM property WHERE zone_id<>$1 AND deleted_at IS NULL LIMIT 1", [ZONE]);
  await as("field", "post", "/visits").send({ propertyId: other.property_id, lat: 10.9, lon: -74.8 }).expect(403);
  await as("planner", "post", "/visits").send({ propertyId: target.propertyId, lat: target.lat, lon: target.lon }).expect(403);

  const { body: visit } = await as("field", "post", "/visits").send({
    propertyId: target.propertyId, lat: target.lat + 0.0003, lon: target.lon, accuracyM: 12,
    observedStructuralState: "poor", notes: "Grietas en muro de carga",
  }).expect(201);
  assert.equal(visit.status, "done");
  assert.ok(visit.distanceToPropertyM > 20 && visit.distanceToPropertyM < 50, String(visit.distanceToPropertyM));
  assert.equal(visit.locationMismatch, false);
  const { body: far } = await as("field", "post", "/visits").send({
    propertyId: pending[1].propertyId, lat: pending[1].lat + 0.01, lon: pending[1].lon }).expect(201);
  assert.equal(far.locationMismatch, true);

  await as("field", "post", `/visits/${visit.id}/photos`).attach("photo", Buffer.from("not an image"), "x.jpg").expect(400);
  await as("field2", "post", `/visits/${visit.id}/photos`).attach("photo", jpegWithExif(), "p.jpg").expect(403);
  const { body: photo } = await as("field", "post", `/visits/${visit.id}/photos`).attach("photo", jpegWithExif(), "p.jpg").expect(201);
  assert.equal(photo.mimeType, "image/jpeg");
  const img = await as("planner", "get", `/visits/${visit.id}/photos/${photo.id}`).buffer(true)
    .parse((res, cb) => { const c = []; res.on("data", (d) => c.push(d)); res.on("end", () => cb(null, Buffer.concat(c))); })
    .expect(200);
  assert.equal(img.headers["content-type"], "image/jpeg");
  assert.equal(img.body.subarray(0, 2).toString("hex"), "ffd8");
  assert.ok(!img.body.includes(Buffer.from("GPS-LAT")), "EXIF must be stripped");
  await as("field2", "get", `/visits/${visit.id}/photos/${photo.id}`).expect(409); // field2 has no zone

  const { body: done } = await as("planner", "get", `/visits?status=done&zoneId=${ZONE}`).expect(200);
  assert.deepEqual(done.find((v) => v.id === visit.id).photoIds, [photo.id]);
  const { body: stillPending } = await as("field", "get", "/visits?status=pending").expect(200);
  assert.ok(!stillPending.some((v) => v.propertyId === target.propertyId));

  await as("field2", "post", `/visits/${far.id}/deactivate`).expect(403);
  await as("planner", "post", `/visits/${far.id}/deactivate`).expect(200);
  const { rows: [kept] } = await db.query("SELECT deleted_at FROM field_visit WHERE id=$1", [far.id]);
  assert.ok(kept.deleted_at instanceof Date, "soft delete keeps the row");
  const { body: back } = await as("field", "get", "/visits?status=pending").expect(200);
  assert.ok(back.some((v) => v.propertyId === pending[1].propertyId));
});

test("Ley 1581 consent: policy, field capture, revocation, family mirror and the pre-send check", async () => {
  const { body: policy } = await http.get("/api/consent/policy").expect(200);
  assert.match(policy.text, /Ley 1581/);
  assert.equal(policy.textSha256.length, 64);

  const { rows: [hh] } = await db.query(`SELECT h.household_id FROM household h JOIN property p
      ON p.ingestion_id=h.ingestion_id AND p.property_id=h.property_id JOIN ingestion e ON e.id=h.ingestion_id AND e.status='published'
     WHERE p.zone_id=$1 AND h.accepts_notifications AND lower(h.data->>'canal_contacto_preferido')='sms' LIMIT 1`, [ZONE]);
  const check = async (householdId, channel) =>
    (await as("planner", "post", "/consent/check").send({ items: [{ householdId, channel }] }).expect(200)).body.decisions[0];

  assert.deepEqual(await check(hh.household_id, "sms").then((d) => [d.allowed, d.basis]), [true, "imported"]);
  assert.deepEqual(await check(hh.household_id, "whatsapp").then((d) => [d.allowed, d.basis]), [false, "no_consent"]);
  assert.equal((await check("HOG-NOPE", "sms")).basis, "household_not_found");
  await as("field", "post", "/consent/check").send({ items: [{ householdId: hh.household_id, channel: "sms" }] }).expect(403);
  await as("planner", "post", "/consent/check").send({ items: [] }).expect(400);

  const record = (role, body) => as(role, "post", "/consent/records").send({ policyVersion: policy.version, ...body });
  await record("field", { householdId: hh.household_id, channel: "sms", accepted: false, policyVersion: "old" }).expect(409);
  const { body: revoked } = await record("field", { householdId: hh.household_id, channel: "sms", accepted: false }).expect(201);
  assert.equal(revoked.source, "field_visit");
  assert.deepEqual(await check(hh.household_id, "sms").then((d) => [d.allowed, d.basis]), [false, "revoked"]);
  const { rows: [mirror] } = await db.query("SELECT accepted FROM family_consent WHERE household_id=$1 AND channel='sms'", [hh.household_id]);
  assert.equal(mirror.accepted, false, "family_consent mirrors the field decision");
  await record("field", { householdId: hh.household_id, channel: "whatsapp", accepted: true }).expect(201);
  await record("field", { householdId: hh.household_id, channel: "email", accepted: true }).expect(201);
  assert.equal((await check(hh.household_id, "email")).basis, "explicit", "email works even before family_consent accepts it");
  assert.deepEqual(await check(hh.household_id, "whatsapp").then((d) => [d.allowed, d.basis, d.policyVersion]),
    [true, "explicit", policy.version]);

  const { rows: [outside] } = await db.query(`SELECT h.household_id FROM household h JOIN property p
      ON p.ingestion_id=h.ingestion_id AND p.property_id=h.property_id JOIN ingestion e ON e.id=h.ingestion_id AND e.status='published'
     WHERE p.zone_id<>$1 LIMIT 1`, [ZONE]);
  await record("field", { householdId: outside.household_id, channel: "sms", accepted: true }).expect(403);
  await record("planner", { householdId: outside.household_id, channel: "sms", accepted: true }).expect(201);

  // The family portal writes family_consent; the trigger appends it to the ledger with the current notice version.
  const { rows: [ing] } = await db.query("SELECT id FROM ingestion WHERE status='published'");
  await db.query("UPDATE family_consent SET accepted=true, updated_at=now() WHERE ingestion_id=$1 AND household_id=$2 AND channel='sms'",
    [ing.id, hh.household_id]);
  const { body: history } = await as("planner", "get", `/households/${hh.household_id}/consents`).expect(200);
  assert.deepEqual(history.records.map((r) => [r.channel, r.accepted, r.source]),
    [["sms", true, "family_portal"], ["email", true, "field_visit"], ["whatsapp", true, "field_visit"], ["sms", false, "field_visit"]]);
  assert.ok(history.records.every((r) => r.policyVersion === policy.version));
  await assert.rejects(db.query("DELETE FROM consent_record"), /append-only/);

  const { rows: [prop] } = await db.query(`SELECT h.property_id FROM household h JOIN ingestion e ON e.id=h.ingestion_id
     AND e.status='published' WHERE h.household_id=$1`, [hh.household_id]);
  const { body: households } = await as("field", "get", `/properties/${prop.property_id}/consents`).expect(200);
  const mine = households.find((h) => h.householdId === hh.household_id);
  assert.deepEqual(mine.current.map((d) => [d.channel, d.basis]), [["sms", "explicit"], ["whatsapp", "explicit"], ["email", "explicit"]]);
  assert.equal(Object.keys(mine).sort().join(), "current,householdId,people", "no contacts or names");

  const { body: zone } = await as("planner", "post", "/consent/check").send({ zoneId: ZONE, channel: "sms" }).expect(200);
  assert.equal(zone.householdsTotal, zone.decisions.length);
  assert.equal(zone.householdsAllowed, zone.decisions.filter((d) => d.allowed).length);
  assert.ok(zone.byBasis.explicit >= 1);
});

test("PDF reports per zone and for all zones (admin and planner only)", async () => {
  const pdf = (role, path) => as(role, "get", path).buffer(true)
    .parse((res, cb) => { const c = []; res.on("data", (d) => c.push(d)); res.on("end", () => cb(null, Buffer.concat(c))); });
  const one = await pdf("planner", `/reports/zones/${ZONE}.pdf`).expect(200);
  assert.equal(one.headers["content-type"], "application/pdf");
  assert.equal(one.body.subarray(0, 5).toString(), "%PDF-");
  const all = await pdf("admin", "/reports/zones.pdf").expect(200);
  assert.ok(all.body.length > one.body.length);
  if (process.env.REPORT_OUT_DIR) {
    await writeFile(join(process.env.REPORT_OUT_DIR, `zone-${ZONE}.pdf`), one.body);
    await writeFile(join(process.env.REPORT_OUT_DIR, "all-zones.pdf"), all.body);
  }
  await as("field", "get", `/reports/zones/${ZONE}.pdf`).expect(403);
  await as("planner", "get", "/reports/zones/ZZ-99.pdf").expect(404);
  const { body } = await as("admin", "get", "/audit-log?action=reports.").expect(200);
  assert.deepEqual(body.items.map((i) => i.action).sort(), ["reports.all_zones_pdf", "reports.zone_pdf", "reports.zone_pdf"]);
  assert.equal(body.items.find((i) => i.details.status === 404).outcome, "failure");
});

test("published sample uses OFICIAL-1 and the base plan projects 214 to 0 critical properties", async () => {
  const { body: indicators } = await as("planner", "get", "/indicators").expect(200);
  assert.deepEqual(indicators.propertiesByLevel, { low: 126, medium: 312, high: 258, critical: 214 });
  const { body: simulation } = await as("planner", "post", "/simulations").send({}).expect(200);
  assert.equal(simulation.summary.target.criticalBefore, 214);
  assert.equal(simulation.summary.target.criticalAfter, 0);
  assert.ok(simulation.summary.target.criticalPeopleLowered > 0);
});

test("QR signup links a family and email consent is written to the ledger", async () => {
  const { rows: [household] } = await db.query(
    "SELECT household_id FROM household h JOIN ingestion i ON i.id=h.ingestion_id WHERE i.status='published' ORDER BY household_id LIMIT 1",
  );
  const { body: invitation } = await as("planner", "post", `/households/${household.household_id}/invitation`).expect(201);
  assert.match(invitation.qrSvg, /<svg/);
  const token = new URLSearchParams(new URL(invitation.url).hash.slice(1)).get("invitation");
  const signup = `/api/invitations/${token}/signup`;
  const email = "qr-family@example.test";
  await http.post(signup).send({ email, password }).expect(201);
  await http.post(signup).send({ email: "other-family@example.test", password }).expect(410);
  // The five staff fixtures already used their own IP bucket. Simulate a different client for this family.
  const login = await http.post("/api/auth/sign-in/email").set("X-Real-IP", "192.0.2.10")
    .send({ email, password }).expect(200);
  const cookie = login.headers["set-cookie"][0].split(";")[0];
  await http.get("/api/family/profile").set("Cookie", cookie).expect(200);
  const { body: profile } = await http.post("/api/family/consent").set("Cookie", cookie)
    .send({ channel: "email", accepted: true }).expect(200);
  assert.ok(profile.consents.some((consent) => consent.channel === "email" && consent.accepted));
  const { body: decisions } = await as("planner", "post", "/consent/check")
    .send({ items: [{ householdId: household.household_id, channel: "email" }] }).expect(200);
  assert.equal(decisions.decisions[0].allowed, true);
});
