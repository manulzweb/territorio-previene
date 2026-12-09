import { riskProfile, type Level, type Threat, type RiskProfile } from './risk-profile';
export interface RiskInput {
  id_inmueble: string; id_zona: string; tipo_amenaza: Threat;
  nivel_amenaza: keyof RiskProfile['hazard'];
  material_predominante: keyof RiskProfile['material'];
  estado_estructural: keyof RiskProfile['condition'];
  tipo_ocupacion: keyof RiskProfile['occupation'];
  pendiente_terreno_pct: number; distancia_cauce_m: number | null;
  distancia_vegetacion_m: number | null; eventos_previos: number;
  num_personas: number; menores_5: number; adultos_mayores: number; personas_discapacidad: number;
  /** Person-weighted household scores, already aggregated over the same published edition. */
  sisbenScore: number; tenureScore: number; imputados: readonly string[];
}
export interface HouseholdRiskInput { num_personas: number; grupo_sisben: keyof RiskProfile['sisben']; tenencia: keyof RiskProfile['tenure'] }
export function householdScores(households: readonly HouseholdRiskInput[], expectedPeople: number, p: RiskProfile = riskProfile): Pick<RiskInput,'sisbenScore'|'tenureScore'> {
  let people=0, sisben=0, tenure=0;
  for(const h of households){const n=nonnegative(h.num_personas,'household population');if(!Number.isInteger(n))throw new Error('Invalid household population');people+=n;sisben+=n*mapped(p.sisben,h.grupo_sisben,'SISBEN');tenure+=n*mapped(p.tenure,h.tenencia,'tenure');}
  if(people!==expectedPeople)throw new Error('Household population mismatch');
  return {sisbenScore:people===0?0:sisben/people,tenureScore:people===0?0:tenure/people};
}
export interface Components { A: number; VF: number; VS: number; E: number }
export interface Factor { variable: string; aporte: number }
export interface RiskResult { id_inmueble: string; puntaje: number; nivel: Level; posicion: number; methodId: string; componentes: Components; aportes: Factor[]; banderas: string[] }
export interface Calibration { methodId: string; revision: string; edicionId: string; p99: number; count: number }
export interface Changes { coef_A?: number; coef_VF?: number; coef_VS?: number; coef_E?: number }
export interface Simulation { etiqueta: 'escenario_simulado'; puntajeAntes: number; puntajeDespues: number; nivelAntes: Level; nivelDespues: Level; componentesDespues: Components }
interface WeightedFactor { variable: string; value: number; weight: number }
interface Breakdown { components: Components; physical: Factor[]; social: Factor[] }
function nonnegative(value: number, label: string): number { if (!Number.isFinite(value) || value < 0) throw new Error(`Invalid ${label}`); return value; }
function unit(value: number, label: string): number { nonnegative(value, label); if (value > 1) throw new Error(`Out of range ${label}`); return value; }
function normalize(value: number, max: number, label: string): number { return Math.min(1, nonnegative(value, label) / max); }
function mapped<T extends string>(map: Readonly<Record<T, number>>, key: T, name: string): number { if (!Object.prototype.hasOwnProperty.call(map,key)) throw new Error(`Unknown ${name}`); return unit(map[key], name); }
function distance(value: number | null, max: number, name: string): number { if (value === null) throw new Error(`Missing applicable ${name}`); return 1-normalize(value,max,name); }
function weighted(factors: WeightedFactor[]): Factor[] { const sum=factors.reduce((a,f)=>a+f.weight,0); return factors.map(f=>({variable:f.variable,aporte:unit(f.value,f.variable)*f.weight/sum})); }
function total(factors: Factor[]): number { return Math.min(1,factors.reduce((a,f)=>a+f.aporte,0)); }
export function components(input: RiskInput, p: RiskProfile = riskProfile): Breakdown {
  if (!input.id_inmueble || !input.id_zona || !['inundacion','deslizamiento','incendio_forestal'].includes(input.tipo_amenaza)) throw new Error('Invalid identity/threat');
  const n=nonnegative(input.num_personas,'num_personas');
  if (!Number.isInteger(n)) throw new Error('Invalid population count');
  const share=(v:number,k:string):number=>{ nonnegative(v,k); if(!Number.isInteger(v)||v>n)throw new Error(`Invalid count ${k}`); return n===0?0:v/n; };
  const w=p.physicalWeights, s=p.socialWeights;
  const physical: WeightedFactor[]=[
    {variable:'material_predominante',value:mapped(p.material,input.material_predominante,'material'),weight:w.material},
    {variable:'estado_estructural',value:mapped(p.condition,input.estado_estructural,'condition'),weight:w.condition},
    {variable:'pendiente_terreno_pct',value:normalize(input.pendiente_terreno_pct,p.scale.slopePct,'slope'),weight:w.slope},
    {variable:'eventos_previos',value:normalize(input.eventos_previos,p.scale.previousEvents,'events'),weight:w.events},
    {variable:'tipo_ocupacion',value:mapped(p.occupation,input.tipo_ocupacion,'occupation'),weight:w.occupation},
  ];
  if(input.tipo_amenaza==='inundacion')physical.push({variable:'distancia_cauce_m',value:distance(input.distancia_cauce_m,p.scale.waterDistanceM,'water distance'),weight:w.distance});
  if(input.tipo_amenaza==='incendio_forestal')physical.push({variable:'distancia_vegetacion_m',value:distance(input.distancia_vegetacion_m,p.scale.vegetationDistanceM,'vegetation distance'),weight:w.distance});
  const social: WeightedFactor[]=[
    {variable:'menores_5',value:share(input.menores_5,'menores_5'),weight:s.children},
    {variable:'adultos_mayores',value:share(input.adultos_mayores,'adultos_mayores'),weight:s.seniors},
    {variable:'personas_discapacidad',value:share(input.personas_discapacidad,'personas_discapacidad'),weight:s.disability},
    {variable:'grupo_sisben',value:n===0?0:unit(input.sisbenScore,'sisbenScore'),weight:s.sisben},
    {variable:'tenencia',value:n===0?0:unit(input.tenureScore,'tenureScore'),weight:s.tenure},
  ];
  const pf=weighted(physical),sf=weighted(social);
  return {components:{A:mapped(p.hazard,input.nivel_amenaza,'hazard'),VF:total(pf),VS:total(sf),E:normalize(n,p.scale.exposurePersons,'exposure')},physical:pf,social:sf};
}
export function raw(c: Components,p:RiskProfile=riskProfile):number {return p.scale.maxScore*c.A*(p.weights.VF*c.VF+p.weights.VS*c.VS)*c.E;}
export function quantile(values:readonly number[],q:number):number {
  if(values.length===0||!Number.isFinite(q)||q<0||q>1)throw new Error('Invalid percentile sample');
  const a=values.map(v=>nonnegative(v,'raw score')).sort((x,y)=>x-y),i=(a.length-1)*q,lo=Math.floor(i),hi=Math.ceil(i);return a[lo]+(a[hi]-a[lo])*(i-lo);
}
export function calibrate(inputs:readonly RiskInput[],edicionId:string,p:RiskProfile=riskProfile):Calibration {
  if(!edicionId||new Set(inputs.map(i=>i.id_inmueble)).size!==inputs.length)throw new Error('Invalid edition or duplicate properties');
  const p99=quantile(inputs.map(i=>raw(components(i,p).components,p)),p.scale.percentile);
  // All-zero cohorts retain zero scores; a positive simulation cannot be scaled against a zero baseline.
  return {methodId:p.id,revision:p.revision,edicionId,p99,count:inputs.length};
}
function scale(r:number,cal:Calibration,p:RiskProfile):number {
  if(cal.methodId!==p.id||cal.revision!==p.revision||!cal.edicionId)throw new Error('Calibration/profile mismatch');
  nonnegative(cal.p99,'p99'); if(cal.p99===0){if(r===0)return 0;throw new Error('Zero baseline cannot scale positive scenario');}
  return Math.min(p.scale.maxScore,r*p.scale.maxScore/cal.p99);
}
export function classify(score:number,p:RiskProfile=riskProfile):Level {
  if(!Number.isFinite(score)||score<0||score>p.scale.maxScore)throw new Error('Invalid score');
  return score>=p.thresholds.critico?'critico':score>=p.thresholds.alto?'alto':score>=p.thresholds.medio?'medio':'bajo';
}
export function evaluate(input:RiskInput,cal:Calibration,p:RiskProfile=riskProfile):RiskResult {
  const b=components(input,p), r=raw(b.components,p), score=scale(r,cal,p),factor=r===0?0:score/r*p.scale.maxScore*b.components.A*b.components.E;
  const aportes=[...b.physical.map(f=>({variable:f.variable,aporte:f.aporte*p.weights.VF*factor})),...b.social.map(f=>({variable:f.variable,aporte:f.aporte*p.weights.VS*factor}))].sort((a,b)=>b.aporte-a.aporte||a.variable.localeCompare(b.variable,'en'));
  return {id_inmueble:input.id_inmueble,puntaje:score,nivel:classify(score,p),posicion:0,methodId:p.id,componentes:b.components,aportes,banderas:[...new Set(input.imputados)].sort().map(x=>`imputado:${x}`)};
}
export function rank(inputs:readonly RiskInput[],cal:Calibration,p:RiskProfile=riskProfile):RiskResult[] {
  if(inputs.length!==cal.count||new Set(inputs.map(i=>i.id_inmueble)).size!==inputs.length)throw new Error('Cohort mismatch');
  return inputs.map(i=>evaluate(i,cal,p)).sort((a,b)=>b.puntaje-a.puntaje||a.id_inmueble.localeCompare(b.id_inmueble,'en')).map((r,i)=>({...r,posicion:i+1}));
}
export function simulate(input:RiskInput,cal:Calibration,changes:Changes,p:RiskProfile=riskProfile):Simulation {
  const before=evaluate(input,cal,p), c={...before.componentes};
  const mapping={coef_A:'A',coef_VF:'VF',coef_VS:'VS',coef_E:'E'} as const;
  for(const k of Object.keys(changes))if(!Object.prototype.hasOwnProperty.call(mapping,k))throw new Error(`Unknown scenario coefficient ${k}`);
  for(const k of Object.keys(mapping) as (keyof Changes)[]){ const v=changes[k]; if(v!==undefined)c[mapping[k]]*=unit(v,k); }
  const after=scale(raw(c,p),cal,p);
  return {etiqueta:'escenario_simulado',puntajeAntes:before.puntaje,puntajeDespues:after,nivelAntes:before.nivel,nivelDespues:classify(after,p),componentesDespues:c};
}
export function exportCsv(results:readonly RiskResult[]):string {
  const esc=(v:string|number)=>`"${String(v).replace(/"/g,'""')}"`;
  return ['id_inmueble,puntaje,nivel,posicion,methodId,A,VF,VS,E,aportes,banderas',...results.map(r=>[r.id_inmueble,r.puntaje,r.nivel,r.posicion,r.methodId,r.componentes.A,r.componentes.VF,r.componentes.VS,r.componentes.E,JSON.stringify(r.aportes),JSON.stringify(r.banderas)].map(esc).join(','))].join('\n')+'\n';
}
/** Suppress small zones; downstream public adapter must also prevent differencing via other filters. */
export function aggregateZones(inputs:readonly RiskInput[],results:readonly RiskResult[],p:RiskProfile=riskProfile) {
  const byId=new Map(results.map(r=>[r.id_inmueble,r]));const zones=new Map<string,{inmuebles:number; niveles:Record<Level,number>}>();
  if(byId.size!==inputs.length||results.length!==inputs.length||new Set(inputs.map(i=>i.id_inmueble)).size!==inputs.length)throw new Error('Aggregate cohort mismatch');
  for(const i of inputs){const r=byId.get(i.id_inmueble);if(!r)throw new Error('Missing risk result');const z=zones.get(i.id_zona)??{inmuebles:0,niveles:{bajo:0,medio:0,alto:0,critico:0}};z.inmuebles++;z.niveles[r.nivel]++;zones.set(i.id_zona,z);}
  return [...zones].sort(([a],[b])=>a.localeCompare(b,'en')).filter(([,z])=>z.inmuebles>=p.minimumPublicCell).map(([codigo,z])=>({codigo,inmuebles:z.inmuebles,nivel: (['critico','alto','medio','bajo'] as const).find(k=>z.niveles[k]>0)??'bajo'}));
}
