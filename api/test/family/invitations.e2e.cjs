// Invitation lifecycle over HTTP against a disposable database: node --test test/family/invitations.e2e.cjs
// (INVITATIONS_TEST_DISPOSABLE_DB=1, DATABASE_URL migrated with `npm run auth:migrate`).
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { after, before, test } = require("node:test");
const { NestFactory } = require("@nestjs/core");
const { Pool } = require("pg");
const request = require("supertest");

assert.equal(process.env.INVITATIONS_TEST_DISPOSABLE_DB, "1", "Use a disposable test database with the migrations applied");
process.env.APP_MODE = "simulation";
process.env.INVITATION_PUBLIC_PER_MINUTE = "12";
const { AppModule } = require("../../dist/src/app.module.js");
const { auth } = require("../../dist/src/auth/auth.js");
const db = new Pool({ connectionString: process.env.DATABASE_URL });
const ingestionId = randomUUID();
const sessions = {};
const password = "local-test-not-reusable";
let app;
let http;

before(async () => {
  await db.query("INSERT INTO ingestion (id,status,created_by) VALUES ($1,'published','tests')", [ingestionId]);
  await db.query(`INSERT INTO property (ingestion_id,property_id,zone_id,neighborhood,hazard_type,people_count,data)
    VALUES ($1,'I-1','ZI-04','Barrio Prueba','flood',4,$2),($1,'I-2','ZI-04','Barrio Prueba','flood',3,'{}'),($1,'I-3','ZI-09','Otro','flood',3,'{}')`,
  [ingestionId, { direccion_aprox: "Cra 1 # 2" }]);
  await db.query(`INSERT INTO household (ingestion_id,household_id,property_id,accepts_notifications,data)
    VALUES ($1,'H-1','I-1',true,'{}'),($1,'H-2','I-2',false,'{}'),($1,'H-3','I-3',false,'{}')`, [ingestionId]);
  app = await NestFactory.create(AppModule, { bodyParser: false, logger: false });
  await app.init();
  http = request(app.getHttpServer());
  for (const role of ["admin", "planner", "field", "family"]) {
    const email = `${role}@example.test`;
    const { user } = await auth.api.createUser({ body: { name: role, email, password, role } });
    const login = await http.post("/api/auth/sign-in/email").send({ email, password }).expect(200);
    sessions[role] = { id: user.id, cookie: login.headers["set-cookie"][0].split(";")[0] };
  }
});

after(async () => {
  await app?.close();
  if (app) await app.get("PG_POOL").end();
  await db.end();
});

const act = (method, path, role) => http[method](`/api${path}`).set("Cookie", sessions[role].cookie);
const tokenOf = (url) => new URL(url).hash.replace("#invitation=", "");

test("only planners issue invitations; admins read and revoke; field and family are refused", async () => {
  await http.post("/api/households/H-1/invitation").expect(401);
  for (const role of ["admin", "field", "family"]) await act("post", "/households/H-1/invitation", role).expect(403);
  for (const role of ["field", "family"]) await act("get", "/zones/ZI-04/invitations", role).expect(403);
  await act("get", "/zones/ZI-04/invitations", "admin").expect(200);
});

test("the QR holds only a URL with an opaque token and the database keeps only its hash", async () => {
  const { body } = await act("post", "/households/H-1/invitation", "planner").expect(201);
  assert.match(body.qrSvg, /^<\?xml|<svg/);
  const token = tokenOf(body.url);
  assert.match(token, /^[0-9a-f-]{36}$/);
  assert.doesNotMatch(body.url, /H-1|I-1|Barrio/);
  const { rows } = await db.query("SELECT token_hash FROM family_invitation WHERE id=$1", [body.id]);
  assert.notEqual(rows[0].token_hash, token);
  assert.match(rows[0].token_hash, /^[0-9a-f]{64}$/);
  const status = await http.get(`/api/invitations/${token}/status`).expect(200);
  assert.deepEqual(Object.keys(status.body).sort(), ["expiresAt", "neighborhood", "valid"]);
  assert.equal(status.body.neighborhood, "Barrio Prueba");
  assert.equal((await http.get(`/api/invitations/${randomUUID()}/status`).expect(200)).body.valid, false);
});

test("regenerating revokes the previous link and the history shows each state", async () => {
  const first = tokenOf((await act("post", "/households/H-2/invitation", "planner").expect(201)).body.url);
  const second = (await act("post", "/households/H-2/invitation", "planner").expect(201)).body;
  assert.equal((await http.get(`/api/invitations/${first}/status`)).body.valid, false);
  assert.equal((await http.get(`/api/invitations/${tokenOf(second.url)}/status`)).body.valid, true);
  const { body: history } = await act("get", "/households/H-2/invitations", "admin").expect(200);
  assert.deepEqual(history.map((h) => h.status), ["active", "revoked"]);
  assert.ok(history.every((h) => !("token" in h) && !("url" in h)));
  await act("post", `/invitations/${second.id}/revoke`, "admin").expect(200);
  assert.equal((await http.get(`/api/invitations/${tokenOf(second.url)}/status`)).body.valid, false);
  await act("post", `/invitations/${second.id}/revoke`, "planner").expect(404);
  await act("post", "/invitations/not-a-uuid/revoke", "planner").expect(400);
});

test("signup consumes the link once, marks it used and refuses a second account", async () => {
  const { body } = await act("post", "/households/H-1/invitation", "planner").expect(201);
  const token = tokenOf(body.url);
  const account = { email: "familia@example.test", password: "contrasena-larga-1", name: "Familia" };
  await http.post(`/api/invitations/${token}/signup`).send(account).expect(201);
  await http.post(`/api/invitations/${token}/signup`).send({ ...account, email: "otra@example.test" }).expect(410)
    .expect(({ body: err }) => assert.equal(err.code, "INVITATION_EXPIRED"));
  const { body: zone } = await act("get", "/zones/ZI-04/invitations", "planner").expect(200);
  const h1 = zone.items.find((i) => i.householdId === "H-1");
  assert.equal(h1.invitation.status, "used");
  assert.ok(h1.invitation.usedAt);
  assert.deepEqual(zone.items.map((i) => i.householdId), ["H-1", "H-2"]);
  assert.equal(zone.summary.used, 1);
  assert.equal(JSON.stringify(zone).includes("familia@example.test"), false);
  await act("post", `/invitations/${body.id}/revoke`, "planner").expect(404);
});

test("expired links report expired and stop working", async () => {
  const { body } = await act("post", "/households/H-2/invitation", "planner").expect(201);
  await db.query("UPDATE family_invitation SET expires_at=now()-interval '1 minute' WHERE id=$1", [body.id]);
  assert.equal((await http.get(`/api/invitations/${tokenOf(body.url)}/status`)).body.valid, false);
  const { body: history } = await act("get", "/households/H-2/invitations", "planner").expect(200);
  assert.equal(history[0].status, "expired");
});

test("batch issues one QR per household of the zone, rejects foreign or oversized lists and is audited", async () => {
  const { body } = await act("post", "/zones/ZI-04/invitations", "planner").send({ householdIds: ["H-1", "H-2"] }).expect(201);
  assert.equal(body.cards.length, 2);
  assert.deepEqual(body.cards.map((c) => c.neighborhood), ["Barrio Prueba", "Barrio Prueba"]);
  await act("post", "/zones/ZI-04/invitations", "planner").send({ householdIds: ["H-3"] }).expect(400);
  await act("post", "/zones/ZI-04/invitations", "planner").send({ householdIds: [] }).expect(400);
  await act("post", "/zones/ZI-04/invitations", "planner")
    .send({ householdIds: Array.from({ length: 101 }, (_, i) => `H-${i}`) }).expect(400);
  await act("post", "/zones/ZI-04/invitations", "admin").send({ householdIds: ["H-1"] }).expect(403);
  const { rows } = await db.query("SELECT action,entity_type,details::text AS details FROM audit_log WHERE action LIKE 'invitation.%' ORDER BY id");
  assert.ok(rows.some((r) => r.action === "invitation.issue"));
  assert.ok(rows.some((r) => r.action === "invitation.issue_batch" && r.entity_type === "zone"));
  assert.ok(rows.some((r) => r.action === "invitation.revoke"));
  const text = rows.map((r) => r.details).join("");
  for (const card of body.cards) assert.equal(text.includes(tokenOf(card.url)), false, "tokens never reach the audit log");
});

test("public token checks are rate limited per client address", async () => {
  let limited = 0;
  for (let i = 0; i < 20; i++) {
    const res = await http.get(`/api/invitations/${randomUUID()}/status`).set("X-Forwarded-For", "203.0.113.9");
    if (res.status === 429) { limited += 1; assert.equal(res.body.code, "RATE_LIMITED"); }
  }
  assert.ok(limited > 0);
});
