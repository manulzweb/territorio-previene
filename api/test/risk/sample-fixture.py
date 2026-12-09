"""Fixture de prueba: salida del pipeline de calidad -> entradas del motor de riesgo.

Uso: python sample-fixture.py <salida_pipeline> <eventos_historicos.csv> <salida.json>
<salida_pipeline> contiene inmuebles_limpios.csv y hogares_limpios.csv (python -m territorio.pipeline).
No reimputa: usa "Sin dato" y las marcas del pipeline tal cual (D-020). Solo biblioteca estándar.
"""
import collections
import csv
import json
import pathlib
import sys

pipe, eventos_csv, out = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2]), pathlib.Path(sys.argv[3])


def read(path):
    with path.open(encoding="utf-8-sig", newline="") as f:
        return list(csv.DictReader(f))


def boolean(v):
    return None if v == "" else v == "True"


def number(v):
    return None if v == "" else float(v)


inmuebles = read(pipe / "inmuebles_limpios.csv")
hogares = collections.defaultdict(list)
for h in read(pipe / "hogares_limpios.csv"):
    hogares[h["id_inmueble"]].append(h)
eventos_zona = collections.Counter(e["id_zona"] for e in read(eventos_csv))

result = []
for r in inmuebles:
    a = {f: r[f] for f in ("id_inmueble", "id_zona", "tipo_amenaza", "nivel_amenaza", "tipo_ocupacion",
                           "material_predominante", "estado_estructural")}
    for f in ("pendiente_terreno_pct", "distancia_cauce_m", "distancia_vegetacion_m"):
        a[f] = number(r[f])
    for f in ("eventos_previos", "num_personas", "menores_5", "adultos_mayores", "personas_discapacidad"):
        a[f] = int(float(r[f]))
    a["tiene_alcantarillado"] = boolean(r["tiene_alcantarillado"])
    a["tiene_muro_contencion"] = boolean(r["tiene_muro_contencion"])
    a["eventos_zona"] = eventos_zona[r["id_zona"]]
    a["imputados"] = [f for f, m in (("material_predominante", "material_imputado"), ("estado_estructural", "estado_imputado")) if r[m] == "True"]
    a["banderas"] = [f for f in ("construccion_nueva_sin_visita", "coordenada_corregida") if r[f] == "True"]
    a["households"] = [{"num_personas": int(h["num_personas"]), "grupo_sisben": h["grupo_sisben"], "tenencia": h["tenencia"]}
                       for h in hogares[r["id_inmueble"]]]
    result.append(a)

assert len(result) == 910 and sum(x["num_personas"] for x in result) == 4560
out.write_text(json.dumps(result, ensure_ascii=False), encoding="utf-8")
print(f"{len(result)} inmuebles -> {out}")
