const assert = require('node:assert/strict');
const fs = require('node:fs');
const engine = require(process.argv[2]);
const inputs = JSON.parse(fs.readFileSync(process.argv[3], 'utf8')).map(({households,...row})=>({...row,...engine.householdScores(households,row.num_personas)}));
const {calibrate,rank,components,evaluate,simulate,quantile,classify,exportCsv,aggregateZones}=engine;
assert.equal(quantile([0,10],.99),9.9);
assert.deepEqual([0,19.999,20,40,60,100].map(x=>classify(x)),['bajo','bajo','medio','alto','critico','critico']);
const cal=calibrate(inputs,'sample-test-only');const rows=rank(inputs,cal);assert.equal(rows.length,910);
assert.deepEqual(rank([...inputs].reverse(),cal),rows);
const counts={bajo:0,medio:0,alto:0,critico:0},people={bajo:0,medio:0,alto:0,critico:0};const map=new Map(inputs.map(x=>[x.id_inmueble,x]));
for(const r of rows){const x=map.get(r.id_inmueble);counts[r.nivel]++;people[r.nivel]+=x.num_personas;assert(r.puntaje>=0&&r.puntaje<=100);for(const v of Object.values(r.componentes))assert(v>=0&&v<=1);assert(Math.abs(r.aportes.reduce((a,b)=>a+b.aporte,0)-r.puntaje)<1e-8);assert.equal(r.banderas.length,x.imputados.length);assert.equal(simulate(x,cal,{coef_E:0}).puntajeDespues,0);assert.equal(simulate(x,cal,{}).puntajeDespues,r.puntaje);assert(simulate(x,cal,{coef_VF:.5}).puntajeDespues<=r.puntaje);}
assert.throws(()=>simulate(inputs[0],cal,{coef_E:-1}));assert.throws(()=>simulate(inputs[0],cal,{unknown:1}));assert.throws(()=>components({...inputs[0],num_personas:-1}));assert.throws(()=>calibrate([...inputs,inputs[0]],'x'));assert.equal(rows.filter(r=>r.banderas.length).length,37);assert.equal(aggregateZones(inputs,rows).length,14);assert.equal(exportCsv(rows).trimEnd().split('\n').length,911);
assert.deepEqual(counts,{bajo:482,medio:283,alto:90,critico:55});assert.deepEqual(people,{bajo:1639,medio:1659,alto:692,critico:570});assert.throws(()=>engine.householdScores([],1));
const report={calibration:cal,distribution:counts,people,imputed:rows.filter(r=>r.banderas.length).length,zones:aggregateZones(inputs,rows).length};console.log(JSON.stringify(report,null,2));
if(process.argv[4])fs.writeFileSync(process.argv[4],exportCsv(rows));
// Independent component checks against known transformations, not just the distribution.
const example={...inputs.find(x=>x.tipo_amenaza==='inundacion'&&x.num_personas>0),nivel_amenaza:'alta',material_predominante:'Materiales recuperados',estado_estructural:'Malo',tipo_ocupacion:'Informal',pendiente_terreno_pct:50,distancia_cauce_m:0,eventos_previos:6,num_personas:10,menores_5:10,adultos_mayores:0,personas_discapacidad:0,sisbenScore:1,tenureScore:1};
const b=components(example).components;assert.equal(b.A,1);assert(Math.abs(b.VF-1)<1e-12);assert(Math.abs(b.VS-.5)<1e-12);assert(Math.abs(b.E-10/15)<1e-12);assert.equal(components({...example,nivel_amenaza:'baja'}).components.A,1/3);assert(components({...example,distancia_cauce_m:200}).components.VF<b.VF);assert.throws(()=>components({...example,distancia_cauce_m:null}));assert.equal(components({...example,num_personas:0,menores_5:0}).components.E,0);assert.equal(components({...example,num_personas:0,menores_5:0}).components.VS,0);
