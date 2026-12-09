// Regresión del perfil OFICIAL-1 1.1.0-sdd09 sobre el sample limpio por el pipeline.
// Uso: node risk-regression.cjs <risk-engine.js compilado> <fixture.json> [resultados_riesgo.csv]
const assert = require('node:assert/strict');
const fs = require('node:fs');
const engine = require(process.argv[2]);
const { calibrate, rank, simulate, classify, quantile, exportCsv, aggregateZones, householdScores } = engine;
const inputs = JSON.parse(fs.readFileSync(process.argv[3], 'utf8')).map(({ households, ...row }) => ({ ...row, ...householdScores(households, row.num_personas) }));

assert.equal(quantile([0, 10], 0.99), 9.9);
assert.deepEqual([0, 19.999, 20, 40, 60, 100].map(x => classify(x)), ['bajo', 'bajo', 'medio', 'alto', 'critico', 'critico']);

const cal = calibrate(inputs, 'sample-test-only');
const rows = rank(inputs, cal);
assert.equal(rows.length, 910);
assert.equal(cal.eRef, 11); // p95 de personas del sample (SDD 09)
assert.deepEqual(rank([...inputs].reverse(), cal), rows);

const byId = new Map(inputs.map(x => [x.id_inmueble, x]));
const counts = { bajo: 0, medio: 0, alto: 0, critico: 0 }, people = { ...counts };
for (const r of rows) {
  const x = byId.get(r.id_inmueble);
  counts[r.nivel]++; people[r.nivel] += x.num_personas;
  assert.ok(r.puntaje >= 0 && r.puntaje <= 100 && r.puntajeSinRecorte >= r.puntaje);
  for (const v of Object.values(r.componentes)) assert.ok(v >= 0 && v <= 1);
  assert.ok(Math.abs(r.puntajeReferencia + r.aportes.reduce((a, b) => a + b.aporte, 0) - r.puntaje) < 1e-8);
  assert.equal(simulate(x, cal, { coef_E: 0 }).puntajeDespues, 0);
  assert.equal(simulate(x, cal, {}).puntajeSinRecorteDespues, r.puntajeSinRecorte);
  assert.ok(simulate(x, cal, { coef_VF: 0.5 }).puntajeSinRecorteDespues <= r.puntajeSinRecorte);
}
for (let i = 1; i < rows.length; i++) assert.ok(rows[i - 1].puntajeSinRecorte >= rows[i].puntajeSinRecorte);

// Distribución de SDD 09 (calibración preliminar 409/314/121/66; difiere en 1 inmueble por la lectura del promedio de hogares).
assert.deepEqual(counts, { bajo: 408, medio: 315, alto: 121, critico: 66 });
assert.deepEqual(people, { bajo: 1263, medio: 1742, alto: 899, critico: 656 });
assert.equal(rows.filter(r => r.banderas.includes('dato_imputado')).length, 37);
assert.equal(rows.filter(r => r.banderas.includes('construccion_nueva_sin_visita')).length, 30);
assert.equal(rows.filter(r => r.banderas.includes('coordenada_corregida')).length, 3);
assert.equal(aggregateZones(inputs, rows).length, 14);
assert.equal(exportCsv(rows).trimEnd().split('\n').length, 911);

assert.throws(() => simulate(inputs[0], cal, { coef_E: -1 }));
assert.throws(() => simulate(inputs[0], cal, { unknown: 1 }));
assert.throws(() => calibrate([...inputs, inputs[0]], 'x'));
assert.throws(() => householdScores([], 1));

console.log(JSON.stringify({ calibration: { rRef: cal.rRef, eRef: cal.eRef, maxEventosZona: cal.maxEventosZona, revision: cal.revision }, distribution: counts, people }, null, 2));
if (process.argv[4]) fs.writeFileSync(process.argv[4], exportCsv(rows));
