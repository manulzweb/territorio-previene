import os
from pathlib import Path

import pytest

from territorio.pipeline import run_pipeline

SAMPLE = os.environ.get("TP_SAMPLE_DIR")
pytestmark = pytest.mark.skipif(not SAMPLE, reason="definir TP_SAMPLE_DIR con el sample del reto")


@pytest.fixture(scope="module")
def res():
    d = Path(SAMPLE)
    return run_pipeline(d / "inmuebles.csv", d / "hogares.csv", d / "zonas_amenaza.geojson")


def test_embudo(res):
    r = res.resumen
    assert (r["inmuebles_recibidos"], r["inmuebles_validos"]) == (915, 910)
    assert r["duplicados"] == 5
    assert r["coordenadas_corregidas"] == 3
    assert r["barrios_normalizados"] == 6
    assert r["vacios_tratados"] == 37
    assert (r["construcciones_2026"], r["construcciones_2026_sin_visita"]) == (41, 30)
    assert (r["hogares"], r["personas"], r["zonas"]) == (1220, 4560, 14)


def test_sin_duplicados_ni_mayusculas_ni_vacios(res):
    i = res.inmuebles
    assert i["id_inmueble"].is_unique
    assert not (i["barrio"] == i["barrio"].str.upper()).any()
    assert i["material_predominante"].notna().all() and i["estado_estructural"].notna().all()


def test_coordenadas_dentro_de_zona_y_joins(res):
    p = {s["paso"]: s for s in res.pasos}
    assert p[3]["sin_resolver"] == []
    assert p[4]["sin_forma_canonica"] == []
    assert p[7]["inmuebles_sin_zona_valida"] == [] and p[7]["inmuebles_personas_inconsistentes"] == []


def test_quality_report_in_english(res, tmp_path):
    import json

    from territorio.pipeline.clean import guardar

    guardar(res, tmp_path)
    rep = json.loads((tmp_path / "quality_report.json").read_text(encoding="utf-8"))
    assert rep["summary"]["propertiesReceived"] == 915 and rep["summary"]["newConstructions2026Unvisited"] == 30
    steps = {s["step"]: s for s in rep["steps"]}
    assert steps[5]["propertiesWithImputedData"] == 37
    assert steps[7]["propertiesWithoutValidZone"] == [] and steps[7]["propertiesWithInconsistentPeople"] == []
    assert not (tmp_path / "reporte_calidad.json").exists()


def test_reupload_of_clean_files_keeps_sin_dato_flagged(res, tmp_path):
    """Re-uploading already clean files: an input "Sin dato" must stay flagged as imputed (risk engine invariant)."""
    d = Path(SAMPLE)
    res.inmuebles.drop(columns=["dato_imputado", "material_imputado", "estado_imputado"]).to_csv(tmp_path / "inm.csv", index=False)
    again = run_pipeline(tmp_path / "inm.csv", d / "hogares.csv", d / "zonas_amenaza.geojson")
    i = again.inmuebles
    sin_dato = (i["material_predominante"] == "Sin dato") | (i["estado_estructural"] == "Sin dato")
    assert sin_dato.sum() > 0
    assert (sin_dato == i["dato_imputado"]).all()
    assert ((i["material_predominante"] == "Sin dato") == i["material_imputado"]).all()
    assert ((i["estado_estructural"] == "Sin dato") == i["estado_imputado"]).all()
