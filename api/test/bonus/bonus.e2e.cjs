const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { readFile } = require("node:fs/promises");
const { after, before, test } = require("node:test");
const { NestFactory } = require("@nestjs/core");
const { Pool } = require("pg");
const request = require("supertest");

assert.equal(process.env.BONUS_TEST_DISPOSABLE_DB, "1", "Use a disposable test database with the migrations applied");
process.env.APP_MODE = "simulation";
const { AppModule } = require("../../dist/src/app.module.js");
const { auth } = require("../../dist/src/auth/auth.js");
const { FamilyService } = require("../../dist/src/family/family.service.js");
const db = new Pool({ connectionString: process.env.DATABASE_URL });
const ingestionId = randomUUID();
const sessions = {};
const password = "local-test-not-reusable";
let app;
let http;

before(async () => {
  await db.query("INSERT INTO ingestion (id,status,created_by) VALUES ($1,'published','tests')", [ingestionId]);
  await db.query("INSERT INTO zone_feature (ingestion_id,zone_id,feature) VALUES ($1,'ZI-04',$2)", [ingestionId,
    { properties: { element: "zone", zoneName: "Test zone", rainThresholdMmH: 20 } }]);
  await db.query(`INSERT INTO property (ingestion_id,property_id,zone_id,neighborhood,hazard_type,people_count,data)
    VALUES ($1,'I-1','ZI-04','Test neighborhood','flood',4,$2)`, [ingestionId,
    { children_under_5: 1, people_with_disability: 1, watercourse_distance_m: 50, structural_condition: "malo" }]);
  await db.query(`INSERT INTO household (ingestion_id,household_id,property_id,accepts_notifications,data)
    VALUES ($1,'H-1','I-1',true,$2),($1,'H-2','I-1',false,$2)`, [ingestionId, { canal_contacto_preferido: "SMS" }]);
  await db.query(`INSERT INTO risk_calibration
    (ingestion_id,method_id,revision,property_count,r_ref,e_ref,max_zone_events,profile,calibration)
    VALUES ($1,'OFICIAL-1','1.1.0-sdd09',1,1,4,0,$2,'{}')`,
  [ingestionId, { w1: 0.6, w2: 0.4, cuts: { medium: 20, high: 40, critical: 60 } }]);
  await db.query(`INSERT INTO risk_result
    (ingestion_id,property_id,method_id,revision,score,unclipped_score,raw_score,reference_score,level,rank,components,contributions,flags)
    VALUES ($1,'I-1','OFICIAL-1','1.1.0-sdd09',68.4,68.4,0.684,0,'critical',1,$2,'[]','[]')`,
  [ingestionId, { hazard: 0.9, physicalVulnerability: 0.8, socialVulnerability: 0.7, exposure: 1 }]);


  app = await NestFactory.create(AppModule, { bodyParser: false, logger: false });
  await app.init();
  http = request(app.getHttpServer());
  for (const [label, role] of [["admin", "admin"], ["planner", "planner"], ["field", "field"],
    ["family", "family"], ["otherFamily", "family"]]) {
    const email = `${label.toLowerCase()}@example.test`;
    const { user } = await auth.api.createUser({ body: { name: label, email, password, role } });
    const login = await http.post("/api/auth/sign-in/email").send({ email, password }).expect(200);
    sessions[label] = { id: user.id, cookie: login.headers["set-cookie"][0].split(";")[0] };
  }
});

after(async () => {
  await app?.close();
  if (app) await app.get("PG_POOL").end();
  await db.end();
});

const notification = { zoneId: "ZI-04", channel: "sms", type: "household_message" };
const act = (method, path, role) => http[method](`/api${path}`).set("Cookie", sessions[role].cookie);

test("RBAC answers 401 without a session and 403 for excluded roles on every endpoint", async () => {
  for (const [method, path, role] of [
    ["get", "/alerts", "field"], ["get", "/indicators", "family"],
    ["get", "/notifications", "field"], ["post", "/notifications", "admin"],
    ["post", `/notifications/${randomUUID()}/approve`, "admin"],
    ["get", "/family/profile", "planner"], ["post", "/family/consent", "field"],
  ]) {
    await http[method](`/api${path}`).expect(401).expect(({ body }) => assert.equal(body.code, "UNAUTHORIZED"));
    await act(method, path, role).expect(403).expect(({ body }) => assert.equal(body.code, "FORBIDDEN"));
  }
});

test("alerts use the sample hourly observations and expose only the aggregate", async () => {
  const { body } = await act("get", "/alerts", "admin").expect(200);
  const rain = await readFile("data/lluvia_horaria_sep2026.csv", "utf8");
  const exceedances = rain.split(/\r?\n/).map((line) => line.split(","))
    .filter(([station, , value]) => station === "EST-01" && Number(value) > 20);
  assert.equal(body.length, 1);
  assert.deepEqual(Object.keys(body[0]).sort(), ["active", "peakAt", "stationId", "zoneId", "zoneName", "peakMmH", "provenance", "exceedances", "thresholdMmH"].sort());
  assert.equal(body[0].exceedances, exceedances.length);
  assert.equal(body[0].peakAt, exceedances.at(-1)[1]);
});

test("notifications show a preview and only one concurrent approval produces a receipt", async () => {
  await act("post", "/notifications", "planner").send({}).expect(400);
  const { body: preview } = await act("post", "/notifications", "planner").send(notification).expect(201);
  assert.match(preview.message, /PRUEBA.*SIMULADO/);
  assert.equal(preview.status, "draft");
  assert.equal(preview.householdsTotal, 2);
  assert.equal(preview.householdsEligible, 1);
  const approvePath = `/notifications/${preview.id}/approve`;
  const statuses = await Promise.all([act("post", approvePath, "planner"), act("post", approvePath, "planner")]);
  assert.deepEqual(statuses.map((r) => r.status).sort(), [202, 409]);
  assert.equal(statuses.find((r) => r.status === 202).body.status, "sent_simulated");
  const { body: [listed] } = await act("get", "/notifications", "admin").expect(200);
  assert.equal(listed.id, preview.id);
  const { rows } = await db.query("SELECT action,details FROM audit_log WHERE details->>'id'=$1 ORDER BY id", [preview.id]);
  assert.deepEqual(rows.map((row) => row.action), ["notification_approved", "notification_attempt", "notification_result"]);
  assert.equal(rows[2].details.accepted, 1);
});

test("indicators project the target computed by the plan", async () => {
  const { body } = await act("get", "/indicators", "field").expect(200);
  assert.equal(body.propertiesByLevel.critical, 1);
  assert.equal(body.peopleByLevel.critical, 4);
  assert.equal(body.reductionTarget.criticalBefore, 1);
  assert.equal(body.reductionTarget.propertiesLowered, 1);
  assert.equal(body.reductionTarget.criticalLowered, 1);
  assert.equal(body.reductionTarget.peopleLowered, 4);
});

test("family uses a single-use link and allows opting out per channel", async () => {
  const svc = app.get(FamilyService);
  const issue = async () => (await svc.issueInvitation("H-1", sessions.planner.id)).url.split("=")[1];
  const profilePath = "/family/profile";
  await act("get", profilePath, "family").expect(403);
  const revoked = await issue();
  await svc.revokeInvitations("H-1", sessions.planner.id);
  await act("get", profilePath, "family").set("X-Family-Invitation", revoked).expect(410);
  const token = await issue();
  const { body } = await act("get", profilePath, "family").set("X-Family-Invitation", token).expect(200);
  assert.equal(body.level, "critical");
  assert.ok(body.whatToDo.length);
  assert.equal(body.score, undefined);
  assert.equal(body.householdId, undefined);
  await act("get", profilePath, "otherFamily").set("X-Family-Invitation", token).expect(410);
  const update = (channel, accepted) => act("post", "/family/consent", "family").send({ channel, accepted });
  await update("email", true).expect(400);
  assert.equal((await update("whatsapp", true).expect(200)).body.acceptsNotifications, true);
  assert.equal((await update("sms", false).expect(200)).body.acceptsNotifications, true);
  assert.equal((await update("whatsapp", false).expect(200)).body.acceptsNotifications, false);
  const { rows } = await db.query("SELECT channel,accepted,updated_at FROM family_consent ORDER BY channel");
  assert.deepEqual(rows.map(({ channel, accepted }) => [channel, accepted]), [["sms", false], ["whatsapp", false]]);
  assert.ok(rows.every((row) => row.updated_at instanceof Date));
  const { body: preview } = await act("post", "/notifications", "planner").send(notification).expect(201);
  assert.equal(preview.householdsEligible, 0);
  await act("post", `/notifications/${preview.id}/approve`, "planner").expect(409);
});
