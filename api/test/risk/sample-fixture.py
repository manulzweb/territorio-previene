"""Test-only fixture; not the published pipeline. Run with sample directory path."""
import csv, json, sys, collections, pathlib
p=pathlib.Path(sys.argv[1]); out=pathlib.Path(sys.argv[2]);
def read(n):
    with (p/n).open(encoding='utf-8-sig',newline='') as f: return list(csv.DictReader(f))
rows={}
for r in read('inmuebles.csv'):
    k=r['id_inmueble']
    if k in rows and rows[k]!=r: raise ValueError('Conflicting duplicate '+k)
    rows[k]=r
hh=collections.defaultdict(list)
for h in read('hogares.csv'): hh[h['id_inmueble']].append(h)
# Explicit test-only modal imputation; actual pipeline must provide its own values and provenance.
fields=['material_predominante','estado_estructural']; modes={f:collections.Counter(r[f] for r in rows.values() if r[f]).most_common(1)[0][0] for f in fields}
result=[]
for k,r in rows.items():
    n=int(r['num_personas']); homes=hh[k]; assert sum(int(h['num_personas']) for h in homes)==n
    a={f:r[f] for f in ('id_inmueble','id_zona','tipo_amenaza','nivel_amenaza','tipo_ocupacion')};a['imputados']=[]
    for f in fields:
        a[f]=r[f] or modes[f]
        if not r[f]: a['imputados'].append(f)
    for f in ('pendiente_terreno_pct','distancia_cauce_m','distancia_vegetacion_m','eventos_previos','num_personas','menores_5','adultos_mayores','personas_discapacidad'): a[f]=float(r[f]) if r[f] else None
    a['households']=[{'num_personas':int(h['num_personas']),'grupo_sisben':h['grupo_sisben'],'tenencia':h['tenencia']} for h in homes]
    result.append(a)
assert len(result)==910 and sum(x['num_personas'] for x in result)==4560
out.write_text(json.dumps(result,ensure_ascii=False),encoding='utf-8')
