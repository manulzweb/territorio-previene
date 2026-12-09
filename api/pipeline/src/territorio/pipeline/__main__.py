"""Uso: python -m territorio.pipeline <carpeta_sample> --out <carpeta_salida>"""
import argparse
from pathlib import Path

from .clean import guardar, run_pipeline


def main() -> None:
    ap = argparse.ArgumentParser(description="Data Quality Pipeline del sample")
    ap.add_argument("sample_dir", type=Path)
    ap.add_argument("--out", type=Path, default=Path("salida_calidad"))
    a = ap.parse_args()
    res = run_pipeline(a.sample_dir / "inmuebles.csv", a.sample_dir / "hogares.csv",
                       a.sample_dir / "zonas_amenaza.geojson")
    guardar(res, a.out)
    r = res.resumen
    print(f"{r['inmuebles_recibidos']} recibidos -> {r['duplicados']} duplicados -> "
          f"{r['coordenadas_corregidas']} coordenadas -> {r['barrios_normalizados']} barrios -> "
          f"{r['vacios_tratados']} vacíos -> {r['inmuebles_validos']} inmuebles válidos")
    print(f"{r['construcciones_2026']} construcciones 2026 ({r['construcciones_2026_sin_visita']} sin visita)")


if __name__ == "__main__":
    main()
