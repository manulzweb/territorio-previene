"""Genera fixtures de DESARROLLO para MSW a partir del sample del reto ya limpiado por el
pipeline de backend-t02 (scripts/sample/*_limpios.csv).

IMPORTANTE: esto NO es el Risk Engine oficial. Es tooling de desarrollo que aplica las reglas
documentadas de OFICIAL-1 (docs/sdd/09-risk-engine.md, pesos y cortes provisionales) para que el
frontend se pueda desarrollar y probar sin backend. Nada de esto se ejecuta en el navegador y los
valores que produce nunca deben presentarse como resultados oficiales (methodId = FIXTURE-OFICIAL-1).

Uso: python3 -I scripts/gen_fixtures.py   (requiere pandas)
"""
import json
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).parent
OUT = ROOT.parent / "src" / "mocks" / "data"
OUT.mkdir(parents=True, exist_ok=True)
METHOD = "FIXTURE-OFICIAL-1"
W1, W2 = 0.6, 0.4
CORTES = [(20, "bajo"), (40, "medio"), (60, "alto")]

inm = pd.read_csv(ROOT / "sample/inmuebles_limpios.csv")
hog = pd.read_csv(ROOT / "sample/hogares_limpios.csv")
zonas = json.loads((ROOT / "sample/zonas_amenaza.geojson").read_text(encoding="utf-8"))
est = pd.read_csv(ROOT / "sample/estaciones_lluvia.csv")
eve = pd.read_csv(ROOT / "sample/eventos_historicos.csv")
reporte = json.loads((ROOT / "sample/reporte_calidad.json").read_text(encoding="utf-8"))

MAT = {"Bloque/concreto": 0.2, "Mixto": 0.5, "Bahareque": 0.7, "Madera": 0.8, "Materiales recuperados": 1.0}
EST = {"Bueno": 0.1, "Regular": 0.5, "Malo": 1.0}
SIS = {"A": 1.0, "B": 0.75, "C": 0.4, "D": 0.1, "Sin encuesta": 0.6}
TEN = {"Posesión sin título": 1.0, "Familiar/cedida": 0.6, "Arriendo": 0.5, "Propia": 0.2}
NIV = {"baja": 1 / 3, "media": 2 / 3, "alta": 1.0}
clip = lambda x: max(0.0, min(1.0, x))  # noqa: E731

ev_zona = eve.groupby("id_zona").size()
ev_max = ev_zona.max()
p95 = float(inm.num_personas.quantile(0.95))

hog["vuln"] = ((hog.menores_5 + hog.adultos_mayores + hog.personas_discapacidad) / hog.num_personas).clip(0, 1)
hog["sis"] = hog.grupo_sisben.map(SIS)
hog["ten"] = hog.tenencia.map(TEN)
hog["acepta"] = hog.acepta_notificaciones.astype(bool)
hog_by = {k: g for k, g in hog.groupby("id_inmueble")}


def variables(r):
    """Variables normalizadas [0,1] de un inmueble (nombre -> valor)."""
    t = r.tipo_amenaza
    if t == "inundacion":
        esp = clip(1 - r.distancia_cauce_m / 200)
    elif t == "deslizamiento":
        esp = clip(r.pendiente_terreno_pct / 60)
    else:
        esp = clip(1 - r.distancia_vegetacion_m / 100)
    hist = float(ev_zona.get(r.id_zona, 0)) / float(ev_max)
    imp_m = r.material_predominante not in MAT
    imp_e = r.estado_estructural not in EST
    if t == "incendio_forestal":
        sin_obra = 0.5
    elif t == "inundacion":
        sin_obra = 0.0 if bool(r.tiene_alcantarillado) else 1.0
    else:
        sin_obra = 0.0 if r.tiene_muro_contencion is True or str(r.tiene_muro_contencion) == "True" else 1.0
    g = hog_by.get(r.id_inmueble)
    vp, sis, ten = (g.vuln.mean(), g.sis.mean(), g.ten.mean()) if g is not None else (0.0, 0.6, 0.5)
    return {
        "nivel_amenaza": NIV[r.nivel_amenaza], "variable_especifica": esp, "historial_zona": hist,
        "material": 0.6 if imp_m else MAT[r.material_predominante],
        "estado": 0.6 if imp_e else EST[r.estado_estructural],
        "ocupacion_informal": 1.0 if r.tipo_ocupacion == "Informal" else 0.0,
        "eventos_previos": min(1.0, r.eventos_previos / 4), "sin_obra": sin_obra,
        "poblacion_vulnerable": float(vp), "sisben": float(sis), "tenencia": float(ten),
        "exposicion": min(1.0, r.num_personas / p95),
    }


def componentes(v, coef=(1, 1, 1)):
    ca, cvf, ce = coef
    A = (0.4 * v["nivel_amenaza"] + 0.4 * v["variable_especifica"] + 0.2 * v["historial_zona"]) * ca
    VF = (0.30 * v["material"] + 0.30 * v["estado"] + 0.15 * v["ocupacion_informal"] + 0.15 * v["eventos_previos"] + 0.10 * v["sin_obra"]) * cvf
    VS = 0.5 * v["poblacion_vulnerable"] + 0.3 * v["sisben"] + 0.2 * v["tenencia"]
    E = v["exposicion"] * ce
    return A, VF, VS, E


def bruto(v, coef=(1, 1, 1)):
    A, VF, VS, E = componentes(v, coef)
    return A * (W1 * VF + W2 * VS) * E


rows = []
for r in inm.itertuples():
    v = variables(r)
    rows.append({"r": r, "v": v, "raw": bruto(v)})
RREF = float(pd.Series([x["raw"] for x in rows]).quantile(0.99))


def puntaje(raw):
    return round(min(100.0, 100 * raw / RREF), 1)


def nivel(p):
    for corte, n in CORTES:
        if p < corte:
            return n
    return "critico"


for x in rows:
    x["p"] = puntaje(x["raw"])
    x["n"] = nivel(x["p"])
order = sorted(rows, key=lambda x: (-x["p"], x["r"].id_inmueble))
for i, x in enumerate(order, 1):
    x["pos"] = i

ETIQ = {
    "nivel_amenaza": "Nivel de amenaza del sitio", "variable_especifica": "Cercanía al cauce / pendiente / vegetación",
    "historial_zona": "Eventos históricos de la zona", "material": "Material predominante",
    "estado": "Estado estructural", "ocupacion_informal": "Ocupación informal", "eventos_previos": "Eventos previos en el inmueble",
    "sin_obra": "Sin obra de protección", "poblacion_vulnerable": "Población vulnerable del hogar",
    "sisben": "Grupo SISBÉN", "tenencia": "Tenencia de la vivienda", "exposicion": "Personas expuestas",
}


def aportes(x):
    out = []
    for k in x["v"]:
        v2 = dict(x["v"]); v2[k] = 0.0
        d = x["p"] - puntaje(bruto(v2))
        out.append({"variable": ETIQ[k], "aporte": round(d, 1)})
    return sorted(out, key=lambda a: -a["aporte"])


def banderas(r):
    b = []
    if r.dato_imputado: b.append("dato_imputado")
    if r.construccion_nueva_sin_visita: b.append("construccion_nueva_sin_visita")
    if r.coordenada_corregida: b.append("coordenada_corregida")
    return b


def mitigable(r):
    return not (r.distancia_cauce_m <= 30 or r.pendiente_terreno_pct >= 45 or (r.distancia_vegetacion_m == r.distancia_vegetacion_m and r.distancia_vegetacion_m <= 15) or r.eventos_previos >= 4)


# --- medidas (docs/sdd/10: reubicar E=0; mitigar A×0.6, VF×0.5) ---
zona_stats = {}
for z, g in pd.DataFrame([{"z": x["r"].id_zona, "n": x["n"]} for x in rows]).groupby("z"):
    zona_stats[z] = float(g.n.isin(["alto", "critico"]).mean())
COEF = {"A": 0.6, "VF": 0.5}


def efecto_plan(x):
    r = x["r"]
    if x["n"] == "critico" and not mitigable(r):
        return (1, 1, 0), "reubicar"
    if zona_stats[r.id_zona] >= 0.15 and x["n"] in ("critico", "alto"):
        vf = COEF["VF"] if r.estado_estructural in ("Malo", "Regular") else 1
        return (COEF["A"], vf, 1), "mitigar"
    return (1, 1, 1), None


def resumen_cambios(sel, coef_fn):
    antes = {"bajo": 0, "medio": 0, "alto": 0, "critico": 0}
    despues = dict(antes)
    cambios = []
    pers_baja = crit_baja = 0
    vuln_a = {"menores5": 0, "adultosMayores": 0, "discapacidad": 0}
    vuln_d = dict(vuln_a)
    for x in sel:
        r = x["r"]
        c, _ = coef_fn(x)
        p2 = puntaje(bruto(x["v"], c))
        n2 = nivel(p2)
        antes[x["n"]] += 1; despues[n2] += 1
        if x["n"] == "critico":
            vuln_a["menores5"] += int(r.menores_5); vuln_a["adultosMayores"] += int(r.adultos_mayores); vuln_a["discapacidad"] += int(r.personas_discapacidad)
        if n2 == "critico":
            vuln_d["menores5"] += int(r.menores_5); vuln_d["adultosMayores"] += int(r.adultos_mayores); vuln_d["discapacidad"] += int(r.personas_discapacidad)
        if n2 != x["n"]:
            cambios.append({"id_inmueble": r.id_inmueble, "nivelAntes": x["n"], "nivelDespues": n2})
            if x["n"] == "critico" and n2 != "critico":
                crit_baja += 1; pers_baja += int(r.num_personas)
    return {"etiqueta": "escenario_proyectado", "antes": antes, "despues": despues, "criticosQueBajan": crit_baja,
            "personasQueBajan": pers_baja, "vulnerablesCriticoAntes": vuln_a, "vulnerablesCriticoDespues": vuln_d,
            "supuestos": [{"nombre": "Coeficiente de amenaza por obra de control (A×)", "valor": COEF["A"]},
                          {"nombre": "Coeficiente de vulnerabilidad física por mejoramiento (VF×)", "valor": COEF["VF"]},
                          {"nombre": "Exposición tras reubicación (E)", "valor": 0}], "cambios": cambios}


# --- archivos ---
def dump(name, obj):
    (OUT / name).write_text(json.dumps(obj, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")


def ptj(x):
    r = x["r"]
    return {"id_inmueble": r.id_inmueble, "puntaje": x["p"], "nivel": x["n"], "posicion": x["pos"], "id_zona": r.id_zona,
            "barrio": r.barrio, "localidad": r.localidad, "tipo_amenaza": r.tipo_amenaza, "personas": int(r.num_personas),
            "banderas": banderas(r)}


dump("inmuebles.json", {"type": "FeatureCollection", "methodId": METHOD, "procedencia": "calculado", "total": len(order),
     "nextCursor": None,
     "features": [{"type": "Feature", "geometry": {"type": "Point", "coordinates": [float(x["r"].longitud), float(x["r"].latitud)]},
                   "properties": ptj(x)} for x in order]})

fichas = {}
for x in order:
    r = x["r"]
    A, VF, VS, E = componentes(x["v"])
    f = ptj(x)
    f.update({"methodId": METHOD, "componentes": {"A": round(A, 3), "VF": round(VF, 3), "VS": round(VS, 3), "E": round(E, 3)},
              "aportes": aportes(x), "direccion_aprox": r.direccion_aprox, "menores_5": int(r.menores_5),
              "adultos_mayores": int(r.adultos_mayores), "personas_discapacidad": int(r.personas_discapacidad),
              "variables": [
                  {"nombre": "Material predominante", "valor": str(r.material_predominante) if r.material_predominante in MAT else "Sin dato (se asume 0,6)", "naturaleza": "observado" if r.material_predominante in MAT else "imputado"},
                  {"nombre": "Estado estructural", "valor": str(r.estado_estructural) if r.estado_estructural in EST else "Sin dato (se asume 0,6)", "naturaleza": "observado" if r.estado_estructural in EST else "imputado"},
                  {"nombre": "Nivel de amenaza del sitio", "valor": str(r.nivel_amenaza), "naturaleza": "observado"},
                  {"nombre": "Eventos previos", "valor": str(int(r.eventos_previos)), "naturaleza": "observado"},
              ]})
    sims = {}
    for nom, c in {"coef_A": (COEF["A"], 1, 1), "coef_VF": (1, COEF["VF"], 1), "coef_E": (1, 1, 0)}.items():
        p2 = puntaje(bruto(x["v"], c)); A2, VF2, VS2, E2 = componentes(x["v"], c)
        sims[nom] = {"etiqueta": "escenario_simulado", "puntajeAntes": x["p"], "puntajeDespues": p2, "nivelAntes": x["n"],
                     "nivelDespues": nivel(p2), "componentesDespues": {"A": round(A2, 3), "VF": round(VF2, 3), "VS": round(VS2, 3), "E": round(E2, 3)}}
    fichas[r.id_inmueble] = {"ficha": f, "simulaciones": sims}
dump("fichas.json", fichas)

dump("zonas.json", {**{k: v for k, v in zonas.items() if k == "type"}, "procedencia": "sintetico_reto",
     "features": [{"type": "Feature", "geometry": ft["geometry"], "properties": {k: ft["properties"].get(k) for k in
                  ("id_zona", "nombre_zona", "tipo_amenaza", "localidad", "umbral_lluvia_mm_h", "nivel_amenaza", "elemento")}}
                  for ft in zonas["features"]]})

# --- indicadores ---
def conteo(sel, key):
    c = {"bajo": 0, "medio": 0, "alto": 0, "critico": 0}
    for x in sel:
        c[x["n"]] += key(x)
    return c

crit = [x for x in rows if x["n"] == "critico"]
META_PLACEHOLDER = None
dump("indicadores.json", {"procedencia": "calculado",
     "inmueblesPorNivel": conteo(rows, lambda x: 1), "personasPorNivel": conteo(rows, lambda x: int(x["r"].num_personas)),
     "vulnerablesEnCritico": {"menores5": int(sum(x["r"].menores_5 for x in crit)), "adultosMayores": int(sum(x["r"].adultos_mayores for x in crit)),
                              "discapacidad": int(sum(x["r"].personas_discapacidad for x in crit))}})

# --- plan por zona y simulación ---
plan, sim_zona = [], {}
nombre_zona = {ft["properties"]["id_zona"]: ft["properties"]["nombre_zona"] for ft in zonas["features"]}
tipo_zona = {ft["properties"]["id_zona"]: ft["properties"]["tipo_amenaza"] for ft in zonas["features"]}
for z in sorted(nombre_zona):
    sel = [x for x in rows if x["r"].id_zona == z]
    s = resumen_cambios(sel, efecto_plan)
    sim_zona[z] = s
    ip = sum(x["p"] * (1 + float((x["r"].menores_5 + x["r"].adultos_mayores + x["r"].personas_discapacidad) / max(1, x["r"].num_personas)))
             for x in sel if x["n"] in ("alto", "critico"))
    medidas = [efecto_plan(x)[1] for x in sel]
    nrel, nmit = medidas.count("reubicar"), medidas.count("mitigar")
    nuevas = sum(1 for x in sel if x["r"].construccion_nueva_sin_visita)
    if nrel > nmit and nrel > 0:
        medida, regla = "reubicar", "Predominan inmuebles críticos con amenaza no mitigable en el sitio (cauce ≤ 30 m, pendiente ≥ 45 %, vegetación ≤ 15 m o ≥ 4 eventos previos)."
    elif nmit > 0:
        medida, regla = "mitigar", "La zona tiene ≥ 15 % de inmuebles críticos o altos y la amenaza es mitigable (obra de control, drenaje o cortafuego)."
    elif nuevas > 0:
        medida, regla = "vigilar_controlar", "Construcciones nuevas (2026) sin visita técnica u ocupación informal: visita técnica y control de ocupación."
    else:
        medida, regla = "comunicar", "Sin medida física aplicable: comunicar a las familias de inmuebles de nivel medio, alto o crítico."
    plan.append({"id_zona": z, "nombre_zona": nombre_zona[z], "tipo_amenaza": tipo_zona[z], "prioridad": 0, "indicePrioridad": round(ip, 1), "medida": medida, "regla": regla,
                 "inmuebles": len(sel), "personas": int(sum(x["r"].num_personas for x in sel)),
                 "meta": {"criticosAntes": s["antes"]["critico"], "criticosDespues": s["despues"]["critico"], "personasQueBajan": s["personasQueBajan"]}})
plan.sort(key=lambda p: (-p["indicePrioridad"], -p["meta"]["criticosAntes"], -p["personas"]))
for i, p in enumerate(plan, 1):
    p["prioridad"] = i
dump("plan.json", plan)

# meta de reducción global (plan completo) para Indicadores
tot = resumen_cambios(rows, efecto_plan)
dump("meta_reduccion.json", {"criticosAntes": tot["antes"]["critico"], "criticosDespues": tot["despues"]["critico"],
     "criticosQueBajan": tot["criticosQueBajan"], "personasQueBajan": tot["personasQueBajan"],
     "vulnerablesCriticoAntes": tot["vulnerablesCriticoAntes"], "vulnerablesCriticoDespues": tot["vulnerablesCriticoDespues"],
     "procedencia": "escenario_proyectado"})
dump("simulacion_zonas.json", sim_zona)

# --- público: agregados por zona (sin ids ni hogares; zonas con < 5 inmuebles se omitirían) ---
RECS = {"inundacion": ["Conozca las rutas de evacuación y puntos de encuentro.", "Evite cruzar cauces crecidos.", "Mantenga limpios los desagües cercanos."],
        "deslizamiento": ["Vigile grietas en el terreno y en los muros.", "Evite acumular agua en laderas.", "Reporte señales de movimiento a las autoridades."],
        "incendio_forestal": ["No haga quemas cerca de vegetación.", "Mantenga despejado el entorno de la vivienda.", "Conozca la ruta de salida."]}
unidades = []
geoms = {}
for ft in zonas["features"]:
    p = ft["properties"]
    if p["elemento"] == "zona":  # una zona puede tener varios polígonos (amenaza alta y media): se unen en un MultiPolygon
        geoms.setdefault(p["id_zona"], {"p": p, "polys": []})["polys"].append(ft["geometry"]["coordinates"])
for zid, g in geoms.items():
    p = g["p"]
    sel = [x for x in rows if x["r"].id_zona == zid]
    if len(sel) < 5:
        continue
    prop_ac = sum(1 for x in sel if x["n"] in ("alto", "critico")) / len(sel)
    n = "critico" if sum(1 for x in sel if x["n"] == "critico") / len(sel) >= 0.15 else "alto" if prop_ac >= 0.3 else "medio" if prop_ac >= 0.1 else "bajo"
    unidades.append({"codigo": zid, "nombre": p["nombre_zona"], "nivel": n, "inmuebles": len(sel), "recomendaciones": RECS[p["tipo_amenaza"]],
                     "alertaActiva": False, "geometria": {"type": "MultiPolygon", "coordinates": g["polys"]}})
dump("publico.json", {"nivelTerritorial": "zona", "unidades": unidades, "procedencia": "calculado"})

# --- calidad / admin ---
imp = float(inm.dato_imputado.mean() * 100)
dump("admin_kpis.json", {"calidad": {"resumen": reporte["resumen"], "pasos": reporte["pasos"]},
     "pendiente": {"id": "0190a0a0-0000-7000-8000-000000000001", "estado": "en_revision", "creadaEn": "2026-12-09T12:00:00Z"},
     "edicion": {"id": "0190a0a0-0000-7000-8000-000000000000", "estado": "publicada", "ultimaCarga": "2026-12-09T00:00:00Z", "methodId": METHOD},
     "inmueblesPorNivel": conteo(rows, lambda x: 1), "imputadosPct": round(imp, 1)})
errs = []
for r in inm.itertuples():
    if r.dato_imputado:
        errs.append({"id": r.id_inmueble, "tabla": "inmuebles", "problema": "Dato imputado (material o estado sin dato)",
                     "campos": {"material_predominante": str(r.material_predominante), "estado_estructural": str(r.estado_estructural)}})
    if r.coordenada_corregida:
        errs.append({"id": r.id_inmueble, "tabla": "inmuebles", "problema": "Coordenadas invertidas corregidas",
                     "campos": {"latitud": str(r.latitud), "longitud": str(r.longitud)}})
dump("errores.json", {"registros": errs})

# --- visitas (campo): construcción nueva sin visita, críticos, imputados altos ---
vis = []
for x in order:
    r = x["r"]
    motivo = None
    if r.construccion_nueva_sin_visita: motivo = "Construcción 2026 sin visita técnica"
    elif x["n"] == "critico": motivo = "Inmueble en nivel crítico"
    elif r.dato_imputado and x["n"] in ("alto", "critico"): motivo = "Dato imputado en nivel alto"
    if motivo:
        vis.append({"id": f"VIS-{r.id_inmueble[4:]}", "id_inmueble": r.id_inmueble, "estado": "pendiente", "prioridad": x["pos"], "motivo": motivo,
                    "nivel": x["n"], "barrio": r.barrio, "direccion_aprox": r.direccion_aprox, "lon": float(r.longitud), "lat": float(r.latitud), "id_zona": r.id_zona})
dump("visitas.json", vis)

pt = lambda df, props: {"type": "FeatureCollection", "procedencia": "sintetico_reto", "features": [  # noqa: E731
    {"type": "Feature", "geometry": {"type": "Point", "coordinates": [float(a.longitud), float(a.latitud)]}, "properties": props(a)} for a in df.itertuples()]}
dump("estaciones.json", pt(est, lambda a: {"id_estacion": a.id_estacion, "nombre": a.nombre, "zonas_cubiertas": a.zonas_cubiertas}))
dump("eventos.json", pt(eve, lambda a: {"id_evento": a.id_evento, "fecha": a.fecha, "tipo_evento": a.tipo_evento, "id_zona": a.id_zona, "personas_afectadas": int(a.personas_afectadas)}))
dump("meta.json", {"methodId": METHOD, "rref": RREF, "generado_desde": "scripts/sample (sample oficial limpiado con backend-t02)", "inmuebles": len(rows)})
print(f"OK {len(rows)} inmuebles; críticos={len(crit)}; Rref={RREF:.4f}")
print(json.dumps(conteo(rows, lambda x: 1)))


# --- meta en indicadores (se añade tras calcular el plan) ---
ind = json.loads((OUT / "indicadores.json").read_text(encoding="utf-8"))
ind["metaReduccion"] = json.loads((OUT / "meta_reduccion.json").read_text(encoding="utf-8"))
dump("indicadores.json", ind)

# --- comunicaciones: elegibilidad por zona (acepta_notificaciones) y alertas por lluvia ---
zona_de = inm.set_index("id_inmueble").id_zona
hog["id_zona"] = hog.id_inmueble.map(zona_de)
elig = {z: {"hogaresTotal": int(len(g)), "hogaresElegibles": int(g.acepta.sum())} for z, g in hog.groupby("id_zona")}
dump("comunicaciones_zonas.json", elig)

lluvia = pd.read_csv(ROOT / "sample/lluvia_horaria_sep2026.csv")
umbral = {ft["properties"]["id_zona"]: ft["properties"]["umbral_lluvia_mm_h"] for ft in zonas["features"] if ft["properties"]["umbral_lluvia_mm_h"] is not None}
ref = pd.to_datetime(lluvia.fecha_hora).max()
alertas = []
for e in est.itertuples():
    ll = lluvia[lluvia.id_estacion == e.id_estacion]
    for z in [x.strip() for x in e.zonas_cubiertas.split(",")]:
        if z not in umbral:
            continue
        sup = ll[ll.lluvia_mm > umbral[z]]
        if sup.empty:
            continue
        ult = sup.sort_values("fecha_hora").iloc[-1]
        alertas.append({"id_zona": z, "nombre_zona": nombre_zona[z], "id_estacion": e.id_estacion, "umbral_mm_h": float(umbral[z]),
                        "pico_mm_h": float(sup.lluvia_mm.max()), "fechaPico": str(ult.fecha_hora), "superaciones": int(len(sup)),
                        "activa": bool((ref - pd.to_datetime(ult.fecha_hora)).total_seconds() <= 24 * 3600), "procedencia": "sintetico_reto"})
alertas.sort(key=lambda a: (not a["activa"], -a["pico_mm_h"]))
dump("alertas.json", alertas)

# --- ficha de familia: hogar de ejemplo (primer inmueble crítico con hogar que acepta notificaciones) ---
QUE_HACER = {
    "inundacion": ["Conozca la ruta de evacuación y el punto de encuentro de su barrio.", "Tenga a mano documentos y medicinas en una bolsa lista.", "Si el cauce crece o llueve fuerte, salga a un sitio alto sin esperar."],
    "deslizamiento": ["Revise grietas en paredes y terreno y avise a las autoridades.", "Evite acumular agua alrededor de la vivienda.", "Si el terreno se mueve o suena, salga de inmediato."],
    "incendio_forestal": ["Mantenga despejada la vegetación seca alrededor de la vivienda.", "No haga quemas.", "Conozca la ruta de salida y el punto de encuentro."],
}
for x in order:
    r = x["r"]
    g = hog_by.get(r.id_inmueble)
    if x["n"] == "critico" and g is not None and bool(g.acepta.any()):
        dump("familia_ficha.json", {"nivel": x["n"], "queHacer": QUE_HACER[r.tipo_amenaza] + ["Las autoridades pueden visitarla para revisar su vivienda."], "barrio": r.barrio,
                                   "nombre_zona": nombre_zona[r.id_zona], "tipo_amenaza": r.tipo_amenaza, "aceptaNotificaciones": True,
                                   "actualizadaEn": "2026-12-09T12:00:00Z", "procedencia": "calculado"})
        break
