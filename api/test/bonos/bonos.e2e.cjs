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
const { FamiliaService } = require("../../dist/src/familia/familia.service.js");
const db = new Pool({ connectionString: process.env.DATABASE_URL });
const edicion = randomUUID();
const sesion = {};
const password = "prueba-local-no-reutilizable";
let app;
let http;

before(async () => {
  await db.query(`CREATE TABLE IF NOT EXISTS resultado_riesgo (
    ingesta_id uuid, id_inmueble text, method_id text, puntaje numeric, nivel text, componentes jsonb, banderas jsonb,
    deleted_at timestamptz, PRIMARY KEY (ingesta_id,id_inmueble,method_id))`);
  await db.query("INSERT INTO ingesta (id,estado,creada_por) VALUES ($1,'publicada','pruebas')", [edicion]);
  await db.query("INSERT INTO zona_elemento (ingesta_id,id_zona,feature) VALUES ($1,'ZI-04',$2)", [edicion,
    { properties: { elemento: "zona", nombre_zona: "Zona de prueba", umbral_lluvia_mm_h: 20 } }]);
  await db.query(`INSERT INTO inmueble (ingesta_id,id_inmueble,id_zona,barrio,tipo_amenaza,num_personas,datos)
    VALUES ($1,'I-1','ZI-04','Barrio de prueba','inundacion',4,$2)`, [edicion,
    { menores_5: 1, personas_discapacidad: 1, distancia_cauce_m: 50, estado_estructural: "malo" }]);
  await db.query(`INSERT INTO hogar (ingesta_id,id_hogar,id_inmueble,acepta_notificaciones,datos)
    VALUES ($1,'H-1','I-1',true,$2),($1,'H-2','I-1',false,$2)`, [edicion, { canal_contacto_preferido: "SMS" }]);
  await db.query(`INSERT INTO resultado_riesgo (ingesta_id,id_inmueble,method_id,puntaje,nivel,componentes,banderas)
    VALUES ($1,'I-1','OFICIAL-1',68.4,'critico',$2,'[]')`, [edicion, { A: 0.9, VF: 0.8, VS: 0.7, E: 1 }]);

  app = await NestFactory.create(AppModule, { bodyParser: false, logger: false });
  await app.init();
  http = request(app.getHttpServer());
  for (const [etiqueta, role] of [["admin", "admin"], ["planificador", "planificador"], ["campo", "campo"],
    ["familia", "familia"], ["otraFamilia", "familia"]]) {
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

const notificacion = { id_zona: "ZI-04", canal: "sms", tipo: "mensaje_hogares" };
const actuar = (metodo, ruta, rol) => http[metodo](`/api${ruta}`).set("Cookie", sesion[rol].cookie);

test("RBAC devuelve 401 sin sesión y 403 ante roles excluidos en cada endpoint", async () => {
  for (const [metodo, ruta, rol] of [
    ["get", "/alertas", "campo"], ["get", "/indicadores", "familia"],
    ["get", "/notificaciones", "campo"], ["post", "/notificaciones", "admin"],
    ["post", `/notificaciones/${randomUUID()}/aprobar`, "admin"],
    ["get", "/familia/ficha", "planificador"], ["post", "/familia/consentimiento", "campo"],
  ]) {
    await http[metodo](`/api${ruta}`).expect(401);
    await actuar(metodo, ruta, rol).expect(403);
  }
});

test("alertas usa observaciones horarias del sample y expone solo el agregado", async () => {
  const { body } = await actuar("get", "/alertas", "admin").expect(200);
  const lluvia = await readFile("data/lluvia_horaria_sep2026.csv", "utf8");
  const superaciones = lluvia.split(/\r?\n/).map((linea) => linea.split(","))
    .filter(([estacion, , valor]) => estacion === "EST-01" && Number(valor) > 20);
  assert.equal(body.length, 1);
  assert.deepEqual(Object.keys(body[0]).sort(), ["activa", "fechaPico", "id_estacion", "id_zona", "nombre_zona", "pico_mm_h", "procedencia", "superaciones", "umbral_mm_h"].sort());
  assert.equal(body[0].superaciones, superaciones.length);
  assert.equal(body[0].fechaPico, superaciones.at(-1)[1]);
});

test("notificaciones muestra vista previa y solo una aprobación concurrente genera un acuse", async () => {
  await actuar("post", "/notificaciones", "planificador").send({}).expect(400);
  const { body: previa } = await actuar("post", "/notificaciones", "planificador").send(notificacion).expect(201);
  assert.match(previa.mensaje, /PRUEBA.*SIMULADO/);
  assert.equal(previa.estado, "borrador");
  assert.equal(previa.hogaresTotal, 2);
  assert.equal(previa.hogaresElegibles, 1);
  const ruta = `/notificaciones/${previa.id}/aprobar`;
  const estados = await Promise.all([actuar("post", ruta, "planificador"), actuar("post", ruta, "planificador")]);
  assert.deepEqual(estados.map((r) => r.status).sort(), [202, 409]);
  assert.equal(estados.find((r) => r.status === 202).body.estado, "enviada_simulada");
  const { body: [listada] } = await actuar("get", "/notificaciones", "admin").expect(200);
  assert.equal(listada.id, previa.id);
  const { rows } = await db.query("SELECT accion,detalle FROM auditoria WHERE detalle->>'id'=$1 ORDER BY id", [previa.id]);
  assert.deepEqual(rows.map((fila) => fila.accion), ["notificacion_aprobada", "notificacion_intento", "notificacion_resultado"]);
  assert.equal(rows[2].detalle.aceptados, 1);
});

test("indicadores proyecta la meta calculada por el plan", async () => {
  const { body } = await actuar("get", "/indicadores", "campo").expect(200);
  assert.equal(body.inmueblesPorNivel.critico, 1);
  assert.equal(body.personasPorNivel.critico, 4);
  assert.equal(body.metaReduccion.criticosAntes, 1);
  assert.equal(body.metaReduccion.criticosQueBajan, 1);
  assert.equal(body.metaReduccion.personasQueBajan, 4);
});

test("familia usa un enlace de un solo uso y permite baja independiente por canal", async () => {
  const svc = app.get(FamiliaService);
  const emitir = async () => (await svc.emitirInvitacion("H-1", sesion.planificador.id)).enlace.split("=")[1];
  const ruta = "/familia/ficha";
  await actuar("get", ruta, "familia").expect(403);
  const revocado = await emitir();
  await svc.revocarInvitaciones("H-1", sesion.planificador.id);
  await actuar("get", ruta, "familia").set("X-Invitacion-Familia", revocado).expect(410);
  const token = await emitir();
  const { body } = await actuar("get", ruta, "familia").set("X-Invitacion-Familia", token).expect(200);
  assert.equal(body.nivel, "critico");
  assert.ok(body.queHacer.length);
  assert.equal(body.puntaje, undefined);
  assert.equal(body.id_hogar, undefined);
  await actuar("get", ruta, "otraFamilia").set("X-Invitacion-Familia", token).expect(410);
  const actualiza = (canal, acepta) => actuar("post", "/familia/consentimiento", "familia").send({ canal, acepta });
  await actualiza("email", true).expect(400);
  assert.equal((await actualiza("whatsapp", true).expect(200)).body.aceptaNotificaciones, true);
  assert.equal((await actualiza("sms", false).expect(200)).body.aceptaNotificaciones, true);
  assert.equal((await actualiza("whatsapp", false).expect(200)).body.aceptaNotificaciones, false);
  const { rows } = await db.query("SELECT canal,acepta,actualizado_en FROM familia_consentimiento ORDER BY canal");
  assert.deepEqual(rows.map(({ canal, acepta }) => [canal, acepta]), [["sms", false], ["whatsapp", false]]);
  assert.ok(rows.every((fila) => fila.actualizado_en instanceof Date));
  const { body: previa } = await actuar("post", "/notificaciones", "planificador").send(notificacion).expect(201);
  assert.equal(previa.hogaresElegibles, 0);
  await actuar("post", `/notificaciones/${previa.id}/aprobar`, "planificador").expect(409);
});
