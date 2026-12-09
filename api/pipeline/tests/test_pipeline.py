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
