# Entregables de Territorio Previene

| Archivo | Contenido |
|---|---|
| [risk-results.csv](risk-results.csv) | Entregable 2. Un inmueble por fila, con `id_inmueble`, puntaje, nivel y posición en el orden de prioridad. |
| [prevention-plan.csv](prevention-plan.csv) | Entregable 3. Una fila por zona con prioridad, medida, cobertura, regla y reducción proyectada de riesgo bajo el escenario base. |
| [integration.pdf](integration.pdf) | Entregable 4. Propuesta de integración institucional, formatos, actualización, notificaciones y privacidad. |

La clasificación utiliza el perfil [OFICIAL-1](../docs/sdd/09-risk-engine.md), revisión `1.4.0-matrix-cuts` (cortes 25/50/75, justificados en ese documento), y el [sample oficial sintético](../data/README.md). El plan aplica las reglas y supuestos del [optimizador](../docs/sdd/10-intervention-optimizer.md). En esta corrida se exportaron 910 inmuebles y 14 zonas: 189 bajos, 388 medios, 244 altos y 89 críticos.

**Meta del plan: 89 críticos, de los cuales 54 se mitigan con obras y 35 se reubican.** En el escenario base proyectado, los 89 salen del nivel crítico. Es una proyección con coeficientes supuestos (obra de control ×0.6, mejoramiento ×0.5), no una medición, y la reubicación no elimina el riesgo físico del inmueble original. `prevention-plan.csv` trae el desglose por zona en `criticos_mitigados` y `criticos_reubicados`.

Para regenerar los CSV, ejecuta `./scripts/demo.sh` desde la raíz y después `python3 scripts/export-deliverables.py`. El script usa el administrador de demo y descarga ambos archivos de la edición publicada por la API. Si la edición cambia durante la exportación, devuelve un error antes de escribir. Para otro entorno, usa `--url` y las variables `ADMIN_EMAIL` y `ADMIN_PASSWORD`.

El PDF resume la [propuesta de integración](../docs/sdd/25-documento-integracion.md) y se regenera con `python3 scripts/build-integration-pdf.py` (requiere `reportlab`; falla si supera las 3 páginas que permite el reto). El [README principal](../README.md) contiene los pasos para evaluar la demo.

> Las cifras de personas y de grupos vulnerables (menores de 5, adultos mayores, discapacidad) no se muestran en la interfaz, los reportes ni el CSV del plan. El motor las usa para calcular el riesgo. Para volver a mostrarlas: `SHOW_PEOPLE_FIGURES=true` en la API y `VITE_SHOW_PEOPLE=true` al construir la web.
