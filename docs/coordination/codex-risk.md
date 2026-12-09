# codex-risk — T05/T06

**Estado:** núcleo aislado listo para revisión; integración bloqueada. Publicación autorizada por el usuario. No se han integrado rutas NestJS ni persistencia.

## Coordinación
Se leyó `docs/coordination/BOARD.md` y `docs/contracts/openapi.yaml` v0.3.0 de `manulzweb/territorio-previene`, rama `claude/project-thread-9bz05l`. SDD 24/27, DECISIONS.md y api/package.json devolvieron 404; el ZIP anterior contiene SDD 09/10 y el documento oficial y sample se revisaron directamente. El núcleo se desarrolló localmente sin tocar otros agentes. La publicación incorpora solo el ámbito de riesgo, pruebas y coordinación.

## Decisiones de perfil
- OFICIAL-1, revisión `1.0.0-draft`, es una adaptación de la fórmula sugerida por el reto; no es metodología validada por autoridad. El score mide exposición humana relativa, no pérdida esperada, probabilidad de desastre ni seguridad del edificio desocupado.
- A: baja 1/3, media 2/3, alta 1. VF: media ponderada de material (25%), estado (30%), pendiente (10%), distancia (15%), eventos previos (10%), formalidad (10%). Para deslizamiento, distancia no aplica y se redistribuyen los pesos; inundación usa cauce; incendio usa vegetación. Pendiente 50%, distancia 200 m y eventos 6 son saturaciones propuestas, no parámetros oficiales. Se requiere validación por amenaza y análisis de sensibilidad; amenaza, pendiente, distancia y eventos pueden compartir información.
- VS: menores 5, adultos mayores y discapacidad (25% cada uno), SISBÉN (15%) y tenencia (10%). Los tres primeros son proporciones respecto a personas; pueden solaparse y no deben sumarse como personas distintas. SISBÉN y tenencia se ponderan por personas en hogares. `Sin encuesta` se trata provisionalmente como 0.5, no como observación de pobreza. La informalidad/tenencia son proxies y deben validarse, no presumir fragilidad individual.
- E: min(personas / 15, 1); E=0 significa ausencia de exposición humana según inventario. No implica ausencia de amenaza, exposición patrimonial o necesidad de inspección.
- Raw = 100*A*(.6*VF+.4*VS)*E. P99 con interpolación lineal sobre todos los scores raw de la edición publicada (incluidos ceros). Score = min(100, 100*raw/P99). Si P99=0 y raw=0, score=0; no se escala un escenario positivo sobre baseline cero. Una simulación conserva P99 de la misma cohorte. No comparar puntajes entre ediciones sin examinar la calibración.
- Clasificación del score exacto: bajo [0,20), medio [20,40), alto [40,60), crítico [60,100]. Orden por score descendente e ID ascendente. Los aportes VF/VS recomponen exactamente el score, condicionados a A y E y al recorte; A/E se muestran como multiplicadores y no como aportes independientes aditivos. No son efectos causales.
- Los imputados recibidos se marcan `imputado:<campo>`. Un valor esencial ausente/inválido se rechaza en vez de convertirse a cero. La edición limpia debe resolver valores y conservar procedencia. No se reimputa en producción.
- What-if: `coef_A`, `coef_VF`, `coef_VS`, `coef_E` en [0,1], sin persistencia, misma calibración. Reubicación: coef_E=0; vigilar/comunicar no reducen el score por sí solas. Solo reducciones en este borrador; escenarios de agravamiento requieren decisión y extensión.
- Agregación pública: por zona, sin IDs de inmuebles ni datos de hogares; nivel máximo de la zona como regla conservadora provisional. Celdas <5 excluidas en el núcleo; el adaptador público debe acordar agrupación, incorporar geometría y metadatos, limitar filtros para evitar inferencia. No se expone ruta pública aún.

## Contratos disponibles
- `RiskInput`, `householdScores`, `Calibration`, `RiskResult`, `Changes`, `Simulation`.
- `components`, `calibrate`, `evaluate`, `rank`, `simulate`, `exportCsv`, `aggregateZones`.
- `PublishedEditionReader` y `PublishedRiskService`: puerto de lectura de snapshot consistente de la edición publicada. El adaptador debe obtener inmueble, agregados de hogares y marcas de imputación desde la misma edición, excluyendo bajas lógicas. No hay acceso directo a Postgres todavía. La calibración se calcula sobre todo el snapshot, nunca solo el inmueble seleccionado.
- `ResultadoRiesgo` y `SimulacionInmuebleResultado` conservan campos de OpenAPI 0.3.0. El contrato todavía no se modifica para no pisar trabajo ajeno. Propuesta a fusionar en `SimulacionInmuebleRequest.properties.cambios`: `type: object`, `additionalProperties: false`, propiedades `coef_A`, `coef_VF`, `coef_VS`, `coef_E` de tipo number con minimum 0 maximum 1. Añadir errores 400, 401, 403, 404, 409/503 (sin edición publicada; acordar código). Incrementar versión coordinadamente cuando se integre. `POST /inmuebles/{id}/simulacion` requiere admin/planificador según v0.3.0. No registrar controller sin guards reales. Exportación CSV privada; el endpoint y permiso deben coordinarse con el agente API.

## Prueba reproducible local
Desde la raíz de este paquete (Node 22, TypeScript global y Python 3):

```bash
tsc --strict --target ES2022 --module commonjs --outDir /tmp/previa-risk-build api/src/risk/*.ts
python api/test/risk/sample-fixture.py /ruta/sample_descomprimido /tmp/previa-risk-fixture.json
node api/test/risk/risk-regression.cjs /tmp/previa-risk-build/risk-engine.js /tmp/previa-risk-fixture.json /tmp/resultados_riesgo.csv
```

Regresión ejecutada realmente sobre el sample: 910 inmuebles únicos, 4560 personas, 37 inmuebles con imputación de prueba, 14 zonas, P99 raw 37.23422933333327. Distribución bajo 482 (1639 personas), medio 283 (1659), alto 90 (692), crítico 55 (570). Las pruebas fijan la distribución, validan rangos, componentes, límites, determinismo ante reordenamiento, suma de aportes, imputaciones, reubicación, identidad de escenario, monotonicidad de mitigación, errores de entradas, agregación y exportación. No es prueba contra el pipeline ni la base publicada. Fixture deduplica duplicados idénticos e imputa material/estado mediante moda global explícitamente para pruebas, nunca escribe al pipeline. Si el pipeline usa otra regla, la distribución variará y la regresión deberá actualizarse justificadamente. No se sube el CSV de resultados ni el sample al repositorio en esta entrega: son artefactos reproducibles y están fuera del ámbito de edición asignado.

## Bloqueos / antes de marcar listo para revisión total
1. Working tree actualizado (SDD 24, 27, DECISIONS, api y BOARD). Confirmar revisión de perfil con mentoría, ponderaciones, escalas y tratamiento de SISBÉN desconocido. No ajustar pesos buscando una distribución atractiva.
2. Acordar contrato físico SQL de edición publicada, campos y provenance. Implementar reader NestJS/Postgres con snapshot transaccional, DTOs y validación runtime, controller con RBAC y permisos de campo/familia donde proceda. No modificar auth/ingestas/pipeline/frontend.
3. Resolver persistencia de versión de calibración y cohorte; añadir edición y revisión a metadata del contrato para trazabilidad. Probar publicación concurrente y aislamiento.
4. Acordar endpoints de exportación/agregados públicos con otros agentes; geometrías, supresión de celdas pequeñas y autorización de vistas operativas.
5. Ejecutar tests en NestJS real, pruebas de integración, regresión sobre edición publicada y code review. Actualizar BOARD y OpenAPI de forma coordinada.
