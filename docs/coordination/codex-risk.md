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

## Revisión 1.1.0-sdd09 (2026-12-09, auditoría Claude, aprobada por Susie)
Ver `AUDITORIA-RISK-ENGINE.md`. Cambios sobre el núcleo de codex-risk:
- **Perfil = SDD 09.** A = 0,4·nivel + 0,4·específica (cauce/200, pendiente/60, vegetación/100) + 0,2·eventos de zona/máximo. VF = 0,30 material + 0,30 estado + 0,15 informal + 0,15·min(1, eventos/4) + 0,10 sin obra (alcantarillado/muro; incendio 0,5). VS = 0,5·proporción vulnerable + 0,3 SISBÉN + 0,2 tenencia (promedio simple de hogares). E = min(1, personas/P95 de la edición) (P95 = 11 en el sample). Tablas de valores de SDD 09.
- **"Sin dato" = 0,6** (D-020) en material y estado; el motor acepta la salida del pipeline tal cual. Banderas `dato_imputado`, `construccion_nueva_sin_visita`, `coordenada_corregida`; `RiskInput` recibe `imputados`, `banderas`, `tiene_alcantarillado`, `tiene_muro_contencion`, `eventos_zona`.
- **Orden por puntaje sin recortar** (`puntajeSinRecorte`); el puntaje mostrado sigue recortado a 100. Los saturados ya no empatan por id.
- **What-if** devuelve también `puntajeSinRecorteAntes/Despues` y `bajaDeNivel`.
- **Explicación**: Shapley exacto de A, VF, VS y E frente al inmueble promedio de la misma amenaza (`puntajeReferencia`), repartido dentro de cada componente por diferencia de término (exacto, f es multilineal). `puntajeReferencia + Σ aportes = puntaje`. Aportes negativos = la variable baja el puntaje respecto del promedio.
- **Zonas**: `niveles` (conteos), `personas`, `pctAltoCritico`, `nivelMaximo`; sin ids ni hogares; supresión < 5.
- **CSV**: `id_inmueble,puntaje,nivel,posicion,...`, números redondeados y sin comillas.
- **`profileSnapshot(cal)` / `PublishedRiskService.perfilEdicion()`**: `w1, w2, rRef, eRef, maxEventosZona, cortes` para `claude-plan` (petición del BOARD).
- Calibración con suma en orden canónico por id (determinismo bit a bit ante permutaciones). Validación de pendiente y distancias aunque la amenaza no las use.
- Fixture lee `inmuebles_limpios.csv`/`hogares_limpios.csv` del pipeline + `eventos_historicos.csv`.

Resultado sobre el sample: R_ref 0,497484, E_ref 11, bajo 408 / medio 315 / alto 121 / crítico 66 (personas 1263/1742/899/656). Coincide con un oráculo Python independiente en los 910 puntajes (1e-9). La calibración preliminar del SDD era 409/314/121/66: la diferencia de 1 inmueble viene de la lectura del promedio de hogares.

```bash
tsc --strict --target ES2022 --module commonjs --outDir /tmp/risk api/src/risk/*.ts
python -m territorio.pipeline <sample> --out /tmp/pipe
python api/test/risk/sample-fixture.py /tmp/pipe <sample>/eventos_historicos.csv /tmp/fx.json
node api/test/risk/risk-regression.cjs /tmp/risk/risk-engine.js /tmp/fx.json resultados_riesgo.csv
```


## Rebalanceo OFICIAL-1 y comparación PLAN-1 — 2026-12-10

- OFICIAL-1 `1.2.0-vulnerability-balance` conserva la fórmula, el P99 y los cortes. Para un inmueble ocupado, la cantidad de residentes solo determina el último 25 % del multiplicador de exposición. Sube el peso del estado estructural y de la composición vulnerable, con aportes separados por grupo. Estos pesos son supuestos del modelo para el reto.
- PLAN-1 asigna mitigación o reubicación a todos los inmuebles críticos. `PlanZone.interventionComparison` contrasta medidas sobre los críticos de cada zona con las mismas hipótesis de riesgo. Las cantidades de obra ausentes dejan el costo parcial.
- La regresión sobre los 910 inmuebles limpios pasa de 408/315/121/66 a 126/312/258/214. Los críticos con 1–4 residentes pasan de 0 a 99. El plan simula 119 críticos bajo mitigación y 95 bajo reubicación.
- Verificación: `cd api && npm test` con PostgreSQL y Redis efímeros, incluyendo `test/risk/risk-bridge.test.ts` y `test/plan/sample-plan.test.ts`. La prueba HTTP que hace la ingesta completa requiere el sample original, incluida su geometría.
- Las ediciones ya publicadas mantienen su revisión y pueden consultarse y simularse. Publicar una nueva edición o restaurar una reemplazada aplica la revisión nueva.

### Calibración de cortes en el PR #16

La revisión `1.3.0-calibrated-cuts` conserva los puntajes y su orden. Con el corte medio en 20 y los cortes alto/crítico en 55/75, el sample queda en 126 bajos, 520 medios, 175 altos y 89 críticos. Hay 33 críticos en inmuebles ocupados por 1–4 residentes. Los cortes son fijos y provisionales para el reto. No se recalculan por cuantil para forzar cuotas en ediciones futuras.

La recomendación de reubicar exige una restricción física según el tipo de amenaza o que la mitigación base deje el inmueble en crítico. El historial de eventos contribuye al puntaje de riesgo. En la prueba del sample, el plan recomienda mitigar 54 críticos y reubicar 35.

### Cortes 25/50/75 (revisión `1.4.0-matrix-cuts`)

La revisión `1.4.0-matrix-cuts` conserva los puntajes y el orden de la 1.3.0 y cambia los cortes a 25/50/75: el sample queda en 189 bajos, 388 medios, 244 altos y 89 críticos. El plan sigue recomendando mitigar 54 críticos y reubicar 35. La justificación comparada de los cortes está en `docs/sdd/09-risk-engine.md`.
