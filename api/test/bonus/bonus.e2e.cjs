const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { readFile } = require("node:fs/promises");
const { after, before, test } = require("node:test");
const { NestFactory } = require("@nestjs/core");
const { Pool } = require("pg");
const request = require("supertest");

assert.equal(process.env.BONOS_TEST_DB_DESECHABLE, "1", "Usa una base de pruebas desechable con las migraciones aplicadas");
process.env.APP_MODE = "simulation";
const { AppModule } = require("../../dist/src/app.module.js");
const { auth } = require("../../dist/src/auth/auth.js");
const { FamilyService } = require("../../dist/src/family/family.service.js");
const db = new Pool({ connectionString: process.env.DATABASE_URL });
const edicion = randomUUID();
const sesion = {};
const password = "prueba-local-no-reutilizable";
let app;
let http;

before(async () => {
  await db.query("INSERT INTO ingestion (id,status,created_by) VALUES ($1,'published','pruebas')", [edicion]);
  await db.query("INSERT INTO zone_feature (ingestion_id,zone_id,feature) VALUES ($1,'ZI-04',$2)", [edicion,
    { properties: { element: "zone", zoneName: "Zona de prueba", rainThresholdMmH: 20 } }]);
  await db.query(`INSERT INTO property (ingestion_id,property_id,zone_id,neighborhood,hazard_type,people_count,data)
    VALUES ($1,'I-1','ZI-04','Barrio de prueba','flood',4,$2)`, [edicion,
    { children_under_5: 1, people_with_disability: 1, watercourse_distance_m: 50, structural_condition: "malo" }]);
  await db.query(`INSERT INTO household (ingestion_id,household_id,property_id,accepts_notifications,data)
    VALUES ($1,'H-1','I-1',true,$2),($1,'H-2','I-1',false,$2)`, [edicion, { canal_contacto_preferido: "SMS" }]);
  await db.query(`INSERT INTO risk_calibration
    (ingestion_id,method_id,revision,property_count,r_ref,e_ref,max_zone_events,profile,calibration)
    VALUES ($1,'OFICIAL-1','1.1.0-sdd09',1,1,4,0,$2,'{}')`,
  [edicion, { w1: 0.6, w2: 0.4, cuts: { medium: 20, high: 40, critical: 60 } }]);
  await db.query(`INSERT INTO risk_result
    (ingestion_id,property_id,method_id,revision,score,unclipped_score,raw_score,reference_score,level,rank,components,contributions,flags)
    VALUES ($1,'I-1','OFICIAL-1','1.1.0-sdd09',68.4,68.4,0.684,0,'critical',1,$2,'[]','[]')`,
  [edicion, { hazard: 0.9, physicalVulnerability: 0.8, socialVulnerability: 0.7, exposure: 1 }]);


  app = await NestFactory.create(AppModule, { bodyParser: false, logger: false });
  await app.init();
  http = request(app.getHttpServer());
  for (const [etiqueta, role] of [["admin", "admin"], ["planificador", "planner"], ["campo", "field"],
    ["familia", "family"], ["otraFamilia", "family"]]) {
    const email = `${etiqueta.toLowerCase()}@example.test`;
    const { user } = await auth.api.createUser({ body: { name: etiqueta, email, password, role } });
    const login = await http.post("/api/auth/sign-in/email").send({ email, password }).expect(200);
    sesion[etiqueta] = { id: user.id, cookie: login.headers["set-cookie"][0].split(";")[0] };
  }
});

after(async () => {
  await app?.close();
  if (app) await app.get("PG_POOL").end();
  await db.end();
});

const notificacion = { zoneId: "ZI-04", channel: "sms", type: "household_message" };
const actuar = (metodo, ruta, rol) => http[metodo](`/api${ruta}`).set("Cookie", sesion[rol].cookie);

test("RBAC devuelve 401 sin sesión y 403 ante roles excluidos en cada endpoint", async () => {
  for (const [metodo, ruta, rol] of [
    ["get", "/alerts", "campo"], ["get", "/indicators", "familia"],
    ["get", "/notifications", "campo"], ["post", "/notifications", "admin"],
    ["post", `/notifications/${randomUUID()}/approve`, "admin"],
    ["get", "/family/profile", "planificador"], ["post", "/family/consent", "campo"],
  ]) {
    await http[metodo](`/api${ruta}`).expect(401).expect(({ body }) => assert.equal(body.code, "UNAUTHORIZED"));
    await actuar(metodo, ruta, rol).expect(403).expect(({ body }) => assert.equal(body.code, "FORBIDDEN"));
  }
});

test("alertas usa observaciones horarias del sample y expone solo el agregado", async () => {
  const { body } = await actuar("get", "/alerts", "admin").expect(200);
  const lluvia = await readFile("data/lluvia_horaria_sep2026.csv", "utf8");
  const superaciones = lluvia.split(/\r?\n/).map((linea) => linea.split(","))
    .filter(([estacion, , valor]) => estacion === "EST-01" && Number(valor) > 20);
  assert.equal(body.length, 1);
  assert.deepEqual(Object.keys(body[0]).sort(), ["active", "peakAt", "stationId", "zoneId", "zoneName", "peakMmH", "provenance", "exceedances", "thresholdMmH"].sort());
  assert.equal(body[0].exceedances, superaciones.length);
  assert.equal(body[0].peakAt, superaciones.at(-1)[1]);
});

test("notificaciones muestra vista previa y solo una aprobación concurrente genera un acuse", async () => {
  await actuar("post", "/notifications", "planificador").send({}).expect(400);
  const { body: previa } = await actuar("post", "/notifications", "planificador").send(notificacion).expect(201);
  assert.match(previa.message, /PRUEBA.*SIMULADO/);
  assert.equal(previa.status, "draft");
  assert.equal(previa.householdsTotal, 2);
  assert.equal(previa.householdsEligible, 1);
  const ruta = `/notifications/${previa.id}/approve`;
  const estados = await Promise.all([actuar("post", ruta, "planificador"), actuar("post", ruta, "planificador")]);
  assert.deepEqual(estados.map((r) => r.status).sort(), [202, 409]);
  assert.equal(estados.find((r) => r.status === 202).body.status, "sent_simulated");
  const { body: [listada] } = await actuar("get", "/notifications", "admin").expect(200);
  assert.equal(listada.id, previa.id);
  const { rows } = await db.query("SELECT accion,detalle FROM auditoria WHERE detalle->>'id'=$1 ORDER BY id", [previa.id]);
  assert.deepEqual(rows.map((fila) => fila.accion), ["notification_approved", "notification_attempt", "notification_result"]);
  assert.equal(rows[2].detalle.accepted, 1);
});

test("indicadores proyecta la meta calculada por el plan", async () => {
  const { body } = await actuar("get", "/indicators", "campo").expect(200);
  assert.equal(body.propertiesByLevel.critical, 1);
  assert.equal(body.peopleByLevel.critical, 4);
  assert.equal(body.reductionTarget.criticalBefore, 1);
  assert.equal(body.reductionTarget.propertiesLowered, 1);
  assert.equal(body.reductionTarget.criticalLowered, 1);
  assert.equal(body.reductionTarget.peopleLowered, 4);
});

test("familia usa un enlace de un solo uso y permite baja independiente por canal", async () => {
  const svc = app.get(FamilyService);
  const emitir = async () => (await svc.issueInvitation("H-1", sesion.planificador.id)).url.split("=")[1];
  const ruta = "/family/profile";
  await actuar("get", ruta, "familia").expect(403);
  const revocado = await emitir();
  await svc.revokeInvitations("H-1", sesion.planificador.id);
  await actuar("get", ruta, "familia").set("X-Family-Invitation", revocado).expect(410);
  const token = await emitir();
  const { body } = await actuar("get", ruta, "familia").set("X-Family-Invitation", token).expect(200);
  assert.equal(body.level, "critical");
  assert.ok(body.whatToDo.length);
  assert.equal(body.score, undefined);
  assert.equal(body.householdId, undefined);
  await actuar("get", ruta, "otraFamilia").set("X-Family-Invitation", token).expect(410);
  const actualiza = (canal, acepta) => actuar("post", "/family/consent", "familia").send({ channel: canal, accepted: acepta });
  await actualiza("email", true).expect(400);
  assert.equal((await actualiza("whatsapp", true).expect(200)).body.acceptsNotifications, true);
  assert.equal((await actualiza("sms", false).expect(200)).body.acceptsNotifications, true);
  assert.equal((await actualiza("whatsapp", false).expect(200)).body.acceptsNotifications, false);
  const { rows } = await db.query("SELECT channel,accepted,updated_at FROM family_consent ORDER BY channel");
  assert.deepEqual(rows.map(({ channel, accepted }) => [channel, accepted]), [["sms", false], ["whatsapp", false]]);
  assert.ok(rows.every((fila) => fila.updated_at instanceof Date));
  const { body: previa } = await actuar("post", "/notifications", "planificador").send(notificacion).expect(201);
  assert.equal(previa.householdsEligible, 0);
  await actuar("post", `/notifications/${previa.id}/approve`, "planificador").expect(409);
});
