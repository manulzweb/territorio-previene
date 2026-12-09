"""Data Quality Pipeline del sample oficial (SDD: DATA-QUALITY.md, D-019, D-020).

Cada paso devuelve conteo, regla y marca por registro; nada se descarta ni se
corrige en silencio. Los registros descartados (duplicados) quedan en el reporte.
"""
from __future__ import annotations

import json
import unicodedata
from dataclasses import dataclass, field
from pathlib import Path

import geopandas as gpd
import pandas as pd

SIN_DATO = "Sin dato"  # el motor de riesgo mapea esto a 0.6 (D-020)
ANIO_NUEVA = 2026
BBOX_MARGEN_GRADOS = 0.1


@dataclass
class PipelineResult:
    inmuebles: pd.DataFrame
    hogares: pd.DataFrame
    pasos: list[dict] = field(default_factory=list)
    resumen: dict = field(default_factory=dict)

    def reporte(self) -> dict:
        return {"resumen": self.resumen, "pasos": self.pasos}


def _sin_tildes(s: str) -> str:
    return "".join(
        c for c in unicodedata.normalize("NFD", s) if unicodedata.category(c) != "Mn"
    )


def _clave(s: str) -> str:
    return " ".join(_sin_tildes(str(s)).casefold().split())


def _vacio(col: pd.Series) -> pd.Series:
    """Missing value: NaN, blank text or the imputation marker itself (any case/spacing)."""
    texto = col.astype("string").str.strip()
    return col.isna() | texto.eq("") | texto.map(lambda v: _clave(v) == _clave(SIN_DATO) if isinstance(v, str) else False).astype(bool)


def _bbox_zonas(zonas: gpd.GeoDataFrame) -> tuple[float, float, float, float]:
    minx, miny, maxx, maxy = zonas.total_bounds
    m = BBOX_MARGEN_GRADOS
    return minx - m, miny - m, maxx + m, maxy + m


def _en_bbox(lat, lon, bbox) -> pd.Series:
    minx, miny, maxx, maxy = bbox
    return lat.between(miny, maxy) & lon.between(minx, maxx)


def run_pipeline(inmuebles_csv, hogares_csv, zonas_geojson) -> PipelineResult:
    inm = pd.read_csv(inmuebles_csv, dtype={"codigo_predial": "string"})
    hog = pd.read_csv(hogares_csv)
    zonas = gpd.read_file(zonas_geojson)
    pasos: list[dict] = []
    recibidos = len(inm)
    pasos.append({"paso": 1, "nombre": "Recepción", "regla": "Leer inmuebles.csv",
                  "afectados": recibidos, "filas_despues": recibidos})

    # 2. Duplicados: un registro por id_inmueble (el más completo; empate = primero).
    inm["_nulos"] = inm.isna().sum(axis=1)
    inm["_orden"] = range(len(inm))
    dup_mask = inm.duplicated("id_inmueble", keep=False)
    inm = inm.sort_values(["id_inmueble", "_nulos", "_orden"])
    descartados = inm[inm.duplicated("id_inmueble", keep="first")]
    inm = inm.drop_duplicates("id_inmueble", keep="first").sort_values("_orden")
    inm = inm.drop(columns=["_nulos", "_orden"]).reset_index(drop=True)
    pasos.append({"paso": 2, "nombre": "Duplicados",
                  "regla": "id_inmueble repetido: se conserva el registro más completo",
                  "afectados": int(len(descartados)), "filas_despues": len(inm),
                  "ids": sorted(descartados["id_inmueble"].unique().tolist())})
    del dup_mask

    # 3. Coordenadas invertidas.
    bbox = _bbox_zonas(zonas)
    inm["coordenada_corregida"] = False
    fuera = ~_en_bbox(inm["latitud"], inm["longitud"], bbox)
    invertible = fuera & _en_bbox(inm["longitud"], inm["latitud"], bbox)
    lat_orig = inm.loc[invertible, "latitud"].copy()
    inm.loc[invertible, "latitud"] = inm.loc[invertible, "longitud"]
    inm.loc[invertible, "longitud"] = lat_orig
    inm.loc[invertible, "coordenada_corregida"] = True
    sin_resolver = fuera & ~invertible
    pasos.append({"paso": 3, "nombre": "Coordenadas invertidas",
                  "regla": "Fuera del bbox de las zonas y válidas al intercambiar lat/lon",
                  "afectados": int(invertible.sum()), "filas_despues": len(inm),
                  "ids": inm.loc[invertible, "id_inmueble"].tolist(),
                  "sin_resolver": inm.loc[sin_resolver, "id_inmueble"].tolist()})

    # 4. Barrios: forma canónica = la más frecuente que no esté toda en mayúsculas.
    barrio = inm["barrio"].astype("string").str.strip()
    todo_mayus = barrio.notna() & (barrio == barrio.str.upper()) & (barrio != barrio.str.lower())
    claves = barrio.map(lambda x: _clave(x) if pd.notna(x) else None)
    canon: dict[str, str] = {}
    for k, grupo in barrio[~todo_mayus].groupby(claves[~todo_mayus]):
        canon[k] = grupo.value_counts().idxmax()
    nuevo = barrio.copy()
    inm["barrio_normalizado"] = False
    sin_canon = []
    for idx in barrio.index[todo_mayus]:
        k = claves[idx]
        if k in canon:
            nuevo[idx] = canon[k]
        else:
            nuevo[idx] = barrio[idx].title()
            sin_canon.append(inm.at[idx, "id_inmueble"])
        inm.at[idx, "barrio_normalizado"] = True
    inm["barrio_original"] = inm["barrio"]
    inm["barrio"] = nuevo
    pasos.append({"paso": 4, "nombre": "Barrios normalizados",
                  "regla": "Nombres en MAYÚSCULAS se llevan a la forma canónica del resto del archivo",
                  "afectados": int(todo_mayus.sum()), "filas_despues": len(inm),
                  "ids": inm.loc[todo_mayus, "id_inmueble"].tolist(),
                  "sin_forma_canonica": sin_canon})

    # 5. Vacíos de material y estado estructural: marca, no descarte (D-020).
    # A blank cell or a "Sin dato" that already comes in the input (e.g. a re-uploaded clean file) is also
    # imputed: the risk engine requires "Sin dato" <=> imputed flag.
    mat_vacio = _vacio(inm["material_predominante"])
    est_vacio = _vacio(inm["estado_estructural"])
    inm["material_imputado"] = mat_vacio
    inm["estado_imputado"] = est_vacio
    inm["dato_imputado"] = mat_vacio | est_vacio
    inm.loc[mat_vacio, "material_predominante"] = SIN_DATO
    inm.loc[est_vacio, "estado_estructural"] = SIN_DATO
    pasos.append({"paso": 5, "nombre": "Vacíos tratados",
                  "regla": f"material/estado vacíos se marcan '{SIN_DATO}' y dato_imputado=True",
                  "afectados": int(mat_vacio.sum() + est_vacio.sum()),
                  "detalle": {"material_predominante": int(mat_vacio.sum()),
                              "estado_estructural": int(est_vacio.sum())},
                  "inmuebles_con_dato_imputado": int(inm["dato_imputado"].sum()),
                  "filas_despues": len(inm)})

    # 6. Construcciones nuevas (2026): se marcan, no se descartan.
    nueva = inm["anio_construccion_aprox"] == ANIO_NUEVA
    sin_visita = nueva & inm["fecha_ultima_visita"].isna()
    inm["construccion_nueva"] = nueva
    inm["construccion_nueva_sin_visita"] = sin_visita
    pasos.append({"paso": 6, "nombre": "Construcciones 2026",
                  "regla": f"anio_construccion_aprox = {ANIO_NUEVA}; sin fecha_ultima_visita",
                  "afectados": int(nueva.sum()), "sin_visita_tecnica": int(sin_visita.sum()),
                  "filas_despues": len(inm)})

    # 7. Validación final.
    zonas_ids = set(zonas["id_zona"].dropna())
    zona_ok = inm["id_zona"].isin(zonas_ids)
    hog = hog[hog["id_inmueble"].isin(inm["id_inmueble"])].reset_index(drop=True)
    personas_hog = hog.groupby("id_inmueble")["num_personas"].sum()
    cmp = inm.set_index("id_inmueble")["num_personas"].sub(personas_hog, fill_value=0)
    inconsistentes = cmp[cmp != 0].index.tolist()
    pasos.append({"paso": 7, "nombre": "Validación final",
                  "regla": "id_zona existe en el GeoJSON; personas del inmueble = suma de sus hogares",
                  "afectados": 0, "filas_despues": len(inm),
                  "inmuebles_sin_zona_valida": inm.loc[~zona_ok, "id_inmueble"].tolist(),
                  "inmuebles_personas_inconsistentes": inconsistentes})

    resumen = {
        "inmuebles_recibidos": recibidos,
        "inmuebles_validos": len(inm),
        "hogares": len(hog),
        "personas": int(inm["num_personas"].sum()),
        "zonas": int(inm["id_zona"].nunique()),
        "duplicados": int(len(descartados)),
        "coordenadas_corregidas": int(invertible.sum()),
        "barrios_normalizados": int(todo_mayus.sum()),
        "vacios_tratados": int(mat_vacio.sum() + est_vacio.sum()),
        "construcciones_2026": int(nueva.sum()),
        "construcciones_2026_sin_visita": int(sin_visita.sum()),
    }
    return PipelineResult(inm, hog, pasos, resumen)


# Report keys in English (contract `QualityReport`, NAMING.md §6). Step names and rules are UI text (Spanish).
SUMMARY_KEYS = {
    "inmuebles_recibidos": "propertiesReceived",
    "inmuebles_validos": "propertiesValid",
    "hogares": "households",
    "personas": "people",
    "zonas": "zones",
    "duplicados": "duplicates",
    "coordenadas_corregidas": "coordinatesCorrected",
    "barrios_normalizados": "neighborhoodsNormalized",
    "vacios_tratados": "blanksHandled",
    "construcciones_2026": "newConstructions2026",
    "construcciones_2026_sin_visita": "newConstructions2026Unvisited",
}
STEP_KEYS = {
    "paso": "step",
    "nombre": "name",
    "regla": "rule",
    "afectados": "affected",
    "filas_despues": "rowsAfter",
    "ids": "ids",
    "sin_resolver": "unresolved",
    "sin_forma_canonica": "noCanonicalForm",
    "detalle": "details",
    "inmuebles_con_dato_imputado": "propertiesWithImputedData",
    "sin_visita_tecnica": "unvisited",
    "inmuebles_sin_zona_valida": "propertiesWithoutValidZone",
    "inmuebles_personas_inconsistentes": "propertiesWithInconsistentPeople",
}


def quality_report(res: PipelineResult) -> dict:
    """Report with English keys, as written to quality_report.json."""
    return {
        "summary": {SUMMARY_KEYS.get(k, k): v for k, v in res.resumen.items()},
        "steps": [{STEP_KEYS.get(k, k): v for k, v in paso.items()} for paso in res.pasos],
    }


def guardar(res: PipelineResult, out_dir) -> None:
    out = Path(out_dir)
    out.mkdir(parents=True, exist_ok=True)
    # Clean rows keep the challenge source columns (input data, NAMING.md §8).
    res.inmuebles.to_csv(out / "inmuebles_limpios.csv", index=False)
    res.hogares.to_csv(out / "hogares_limpios.csv", index=False)
    (out / "quality_report.json").write_text(
        json.dumps(quality_report(res), ensure_ascii=False, indent=2), encoding="utf-8"
    )
