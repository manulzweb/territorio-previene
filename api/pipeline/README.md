# Backend

Data Quality Pipeline (T02). Python 3.11+.

```
pip install -e ".[dev]"
python -m territorio.pipeline <carpeta_con_el_sample> --out salida_calidad
TP_SAMPLE_DIR=<carpeta_con_el_sample> pytest
```
Salida: `inmuebles_limpios.csv`, `hogares_limpios.csv`, `quality_report.json` (claves en inglés, contrato `QualityReport`).
