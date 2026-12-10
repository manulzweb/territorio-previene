# Entregables de Territorio Previene

| Archivo | Contenido |
|---|---|
| [risk-results.csv](risk-results.csv) | Entregable 2. Un inmueble por fila, con `id_inmueble`, puntaje, nivel y posición en el orden de prioridad. |
| [prevention-plan.csv](prevention-plan.csv) | Entregable 3. Una fila por zona con prioridad, medida, cobertura, regla y reducción proyectada de riesgo bajo el escenario base. |
| [integration.pdf](integration.pdf) | Entregable 4. Propuesta de integración institucional, formatos, actualización, notificaciones y privacidad. |

La clasificación utiliza el perfil [OFICIAL-1](../docs/sdd/09-risk-engine.md) y el [sample oficial sintético](../data/README.md). El plan aplica las reglas y supuestos del [optimizador](../docs/sdd/10-intervention-optimizer.md). En esta corrida se exportaron 910 inmuebles y 14 zonas. El escenario base proyecta 89 → 0 inmuebles críticos y 539 personas que salen de ese nivel.

Para regenerar los CSV, ejecuta `./scripts/demo.sh` desde la raíz y después `python3 scripts/export-deliverables.py`. El script usa el administrador de demo y descarga ambos archivos de la edición publicada por la API. Si la edición cambia durante la exportación, devuelve un error antes de escribir. Para otro entorno, usa `--url` y las variables `ADMIN_EMAIL` y `ADMIN_PASSWORD`.

El PDF resume la [propuesta de integración](../docs/sdd/25-documento-integracion.md). El [README principal](../README.md) contiene los pasos para evaluar la demo.
