# claude-risk-integration — integración NestJS/Postgres del Risk Engine (T04/T05/T06b/T08)

**Rama:** `feature/risk-engine-v1.1` (worktree `.worktrees/risk-engine`) · **Fecha:** 2026-12-09 · **Perfil:** OFICIAL-1 `1.1.0-sdd09` (sin cambios de metodología, pesos, escalas ni cortes).

## Qué se entregó

| Archivo | Rol |
|---|---|
| `api/sql/002_risk.sql` | Tablas `risk_calibration` (snapshot de calibración y perfil por edición + método) y `risk_result` (PK `ingestion_id, method_id, property_id`; `score`, `unclipped_score`, `raw_score`, `reference_score`, `level`, `rank`, `components`, `contributions`, `flags`, `revision`, `computed_at`, `deleted_at`). Idempotente (`IF NOT EXISTS`), solo soft delete. |
| `api/src/risk/risk-input.mapper.ts` | Puente fila limpia del pipeline (`inmueble.datos` / `hogar.datos`) → `RiskInput`. Acepta claves fuente (hoy) e inglesas (tras la migración de claude-backend) en un único mapa. No reimputa: "Sin dato" pasa tal cual y queda en `imputados` (D-020). |
| `api/src/risk/risk-api.mapper.ts` | Traducción motor (español SDD 09) ↔ API/BD (inglés NAMING): niveles, amenazas, banderas, componentes, variables de aportes; `toStored`, `toSimulationResult`, `resultsCsv`. |
| `api/src/risk/risk.ports.ts` | Puertos `PublishedEditionReader` (reemplaza el borrador `PublishedRiskService`, eliminado) y `RiskResultStore`. |
| `api/src/risk/pg-edition.reader.ts` | Adaptador Postgres del lector: edición + inmuebles + hogares en un snapshot `REPEATABLE READ READ ONLY`, sin filas con baja lógica. |
| `api/src/risk/pg-risk-result.store.ts` | Persistencia transaccional (lock consultivo por edición, upsert masivo con `jsonb_to_recordset`, baja lógica de filas obsoletas) y lecturas de las rutas. |
| `api/src/risk/zone-events.source.ts` + `api/data/eventos_historicos.csv` | Eventos históricos por zona (término historial de A). La ingesta no sube este archivo; se lee de los datos de contexto (`RISK_EVENTS_CSV`, por defecto `data/eventos_historicos.csv`, copiado del sample oficial). |
| `api/src/risk/property.presenter.ts` | DTO del contrato: `PropertyCollection` (GeoJSON, cursor opaco por `rank`), `PropertyDetail` (variables por nombre de columna fuente y naturaleza). |
| `api/src/risk/risk.service.ts` | `RiskService.computeIngestion(ingestionId)` + casos de uso de las rutas. |
| `api/src/risk/properties.controller.ts`, `risk.module.ts`, `risk.errors.ts` | Rutas, módulo (exporta `RiskService`) y errores `{code, message, details}`. |
| `api/src/app.module.ts` | Solo se añadió `RiskModule` (import + entrada en `imports`). |
| `api/test/risk/*.test.ts`, `api/test/risk/sample.ts`, `api/test/risk/fixtures/*` | Pruebas vitest; fixtures = salida real del pipeline sobre el sample (hogares sin columnas de contacto). |
| `docs/coordination/NAMING.md` §12 | Nombres nuevos añadidos (append). |

Núcleo puro (`risk-engine.ts`, `risk-profile.ts`) **sin cambios**: la traducción a inglés ocurre en la frontera (`risk-api.mapper.ts`, `risk-input.mapper.ts`). Renombrar los identificadores españoles del núcleo queda como deuda (ver Pass 2).

## Integración pendiente de otros agentes

### claude-backend (hook de publicación; no se tocó `api/src/ingestas`)
1. Importar `RiskModule` en el módulo de ingestas (o seguir con el `AppModule` actual, que ya lo importa) e inyectar `RiskService` (`import { RiskService } from "../risk/risk.service.js"`).
2. En `publicar(id, …)` y `restaurar(id, …)`, **después del `COMMIT`**: `await this.risk.computeIngestion(id)`. Es idempotente (upsert por `ingestion_id + method_id + property_id`), así que puede reintentarse. Si falla, la edición queda publicada y las rutas de riesgo responden `503 RISK_UNAVAILABLE` hasta recalcular; recomendado registrar `auditoria` `riesgo.fallido` y devolver el error. Opcional: llamarlo también al crear la ingesta (estado en revisión) para previsualizar; solo se rechazan ediciones `rejected`/`failed`.
3. Errores que lanza: `HttpException` 404 `NOT_FOUND` (edición inexistente), 409 `CONFLICT` (rechazada/fallida/vacía) y `RiskInputError` (fila incoherente: categoría desconocida, personas de hogares que no suman, conteo no entero).
4. Migración NAMING §9: `pg-edition.reader.ts` y `pg-risk-result.store.ts` consultan hoy `ingesta(estado, …)`, `inmueble(ingesta_id, id_inmueble, id_zona, barrio, localidad, latitud, longitud, num_personas, tipo_amenaza, datos)` y `hogar(ingesta_id, id_inmueble, id_hogar, datos)`; `002_risk.sql` referencia `ingesta(id)`. Al recrear el esquema en inglés hay que cambiar esos nombres (marcados con `TODO(claude-backend migration)`); el contenido de `datos` ya se lee en ambos idiomas. Los valores de estado se aceptan en ambos idiomas.
5. Roles: las rutas usan `admin`, `planner`, `field` (contrato v1.0.0). Hasta migrar `roles.ts` y `user.role`, un usuario con `planificador`/`campo` recibe 403.
6. Zona de `field`: el contrato limita `field` a su zona asignada; la sesión aún no expone la asignación (`PUT /users/{userId}/zone`). TODO en `properties.controller.ts`: cuando exista, filtrar `zoneId` por la zona de la sesión y devolver 403/404 para inmuebles de otra zona.

### claude-plan (adaptador; no se tocó `api/src/plan`)
- `risk_result` ya tiene las columnas que lee `pg-risk.adapter.ts` del working tree principal: `property_id`, `score` (double precision), `level` (`low|medium|high|critical`), `components` (`{hazard, physicalVulnerability, socialVulnerability, exposure}`), `flags` (array JSON de strings en inglés). Filtro: `ingestion_id = <publicada> AND method_id = 'OFICIAL-1' AND deleted_at IS NULL`.
- **Sustituir `deriveRRef`** por la calibración persistida: `SELECT r_ref, profile FROM risk_calibration WHERE ingestion_id = $1 AND method_id = $2 AND deleted_at IS NULL`. `profile` = `{methodId, revision, edicionId, w1, w2, rRef, eRef, maxEventosZona, cortes: {medio, alto, critico}}` (cortes 20/40/60). Así el plan usa la misma R_ref que el motor.
- Si no hay fila en `risk_calibration` → `RiskUnavailableError` (503). Si `revision` difiere de `1.1.0-sdd09` → `INCONSISTENT_RISK_PROFILE` (409).
- Para escenarios por inmueble con la misma calibración puede inyectar `RiskService` (exportado por `RiskModule`) en lugar de recalcular.

## Desviaciones y decisiones
- Nombre del método: `computeIngestion` (NAMING §9: `calcularEdicion` → `computeIngestion`), no `computeEdition` como decía el encargo.
- Extras permitidos por el contrato (no tiene `additionalProperties: false`): `PropertyDetail.unclippedScore`, `referenceScore`, `revision`, `contributions[].component`; `PropertySimulationResult.unclippedScoreBefore/After`, `levelDrops`. Añadidos a NAMING §12.
- `contributions[].variable` usa nombres JSON en inglés (NAMING §8.1 + §12); `variables[].name` usa la columna fuente, como pide el contrato.
- `GET /properties` y `GET /properties/{id}` no listan 409 en el contrato; sin edición publicada se devuelve `409 NO_PUBLISHED_EDITION` (código de NAMING §7) y sin resultados `503 RISK_UNAVAILABLE`. Sugerencia a claude-contract: añadir `'409': NoPublishedEdition` (y 503 donde falta) en las cuatro operaciones de `risk`.
- `provenance` de `PropertyCollection`: `synthetic_challenge` en modo simulación, `calculated` en producción.
- Inmuebles sin coordenadas no salen en el GeoJSON (el contrato exige `PointGeometry`); en el sample no hay ninguno.
- `results.csv`: cabecera oficial `id_inmueble,puntaje,nivel,posicion` + auxiliares `puntaje_sin_recorte,method_id,revision,A,VF,VS,E,banderas`; niveles en español; banderas en inglés (códigos).
- La simulación usa la calibración persistida de la edición publicada (no recalibra) y la entrada del inmueble releída de la misma edición. Si `eventos_historicos.csv` cambiara entre cálculo y simulación, el término historial podría diferir: se recomienda recalcular la edición tras cambiar ese archivo.

## Autorrevisión

### Pass 1 · Corrección
- **Contrato v1.0.0, campo por campo.** `PropertyCollection` (`type, features[], nextCursor, total, methodId, provenance`), `PropertyFeatureProps` (los 10 requeridos, `hazardType`/`level` en inglés, geometría `[lon, lat]`), `RiskResult`/`PropertyDetail` (`propertyId, score, level, rank, methodId, components{hazard, physicalVulnerability, socialVulnerability, exposure}, contributions[{variable, contribution}], flags`, `approxAddress, neighborhood, locality, zoneId, hazardType, people, childrenUnder5, olderAdults, peopleWithDisability, variables[{name, value, nature}]`), `PropertySimulationRequest.factors` (solo las 4 claves, números en [0,1]; cualquier otra → 400), `PropertySimulationResult` (`label: simulated_scenario`, before/after, `componentsAfter`). Filtros `locality, neighborhood, zoneId, hazardType, level, limit (1..1000, def. 100), cursor`; parámetros en español o desconocidos → 400. Roles según `x-roles`.
- **Errores:** sin edición publicada → 409 `NO_PUBLISHED_EDITION`; publicada sin cálculo o sin tabla → 503 `RISK_UNAVAILABLE`; calibración guardada con otra revisión → 409 `INCONSISTENT_RISK_PROFILE`; inmueble inexistente → 404 `NOT_FOUND`; entrada inválida → 400 `VALIDATION_ERROR`. Cuerpo `{code, message, details?}` con mensaje en español.
- **Cero personas:** E = 0 y VS = 0 → puntaje 0, nivel `low` (prueba). **Saturación:** un inmueble con puntaje 100 (sin recortar 118,2) muestra reducción en `unclippedScoreAfter` (109,3) aunque `scoreAfter` siga en 100; reubicación (`exposure: 0`) → 0 y `levelDrops: true`; identidad → sin cambio. **Imputados:** "Sin dato" pasa sin reimputar, 37 inmuebles con `imputed_data`, la ficha marca `material_predominante`/`estado_estructural` como `imputed`; filas sin bandera por campo se resuelven por el valor. **Coordenada corregida:** `latitud/longitud` con naturaleza `estimated`. **Datos incoherentes:** categoría desconocida, conteo no entero, hogares que no suman → `RiskInputError` (nunca cero silencioso).
- **Idempotencia:** recalcular hace upsert por `(ingestion_id, method_id, property_id)` y baja lógica de filas que ya no estén; dos ejecuciones seguidas dejan 910 filas, 0 borradas, 1 calibración (verificado en Postgres). Lock consultivo por edición contra cálculos concurrentes.
- **Calibración fija:** la simulación usa la calibración persistida (no recalibra con un inmueble); el orden usa el puntaje sin recortar.
- Riesgo residual: la zona de `field` no se filtra (TODO); `eventos_historicos.csv` vive fuera de la edición.

### Pass 2 · Ingeniería
- **SOLID:** puertos (`PublishedEditionReader`, `RiskResultStore`) e implementaciones Postgres separadas; `RiskService` no conoce SQL; controller delgado; presentación y validación en funciones puras. **DRY:** un solo mapa de claves fuente/inglés (`risk-input.mapper.ts`) y uno de vocabulario motor/API (`risk-api.mapper.ts`). **KISS:** sin capa de caché ni ORM; inserción masiva con `jsonb_to_recordset`.
- **Código muerto:** se eliminó `published-risk-service.ts` (borrador sin consumidores, sustituido por `RiskService`). `exportCsv`/`aggregateZones` del núcleo siguen usados por la regresión; `aggregateZones` aún no tiene ruta (`/public/aggregates` no tiene dueño).
- **Nombres:** todo el código nuevo en inglés según NAMING; nombres nuevos añadidos en NAMING §12. **Deuda:** el núcleo puro conserva identificadores españoles (`id_inmueble`, `puntaje`, `nivel`, `edicionId`, valores `bajo…`); no se renombró para no tocar la regresión validada ni el oráculo; la traducción es en la frontera. SQL de 001 aún en español (dependencia de claude-backend).
- Sin `any`. `tsc --noEmit`: 0 errores en archivos de riesgo; los únicos errores del proyecto son preexistentes en `src/alertas/alertas.controller.ts` (tipos de `csv-parse`, codex-api-bonus), archivo no tocado.

### Pasada funcional (comandos ejecutados y salida)
Entorno: Docker (`python:3.12-slim`, `node:22-bookworm-slim`, `postgres:15-alpine`, red propia), contenedores y red eliminados al terminar.
1. Pipeline real sobre el sample oficial: `python -m territorio.pipeline /sample --out /out` → `915 recibidos -> 5 duplicados -> 3 coordenadas -> 6 barrios -> 37 vacíos -> 910 inmuebles válidos; 41 construcciones 2026 (30 sin visita)`. Su salida es `api/test/risk/fixtures/` (hogares sin columnas de contacto).
2. `npx tsc -p . --noEmit` → solo los 2 errores preexistentes de `alertas.controller.ts`.
3. `npm test` (vitest 3.2.7) → **7 archivos, 73 pruebas, todas pasan** (riesgo: 30 nuevas en 4 archivos; plan 39 y bonos 4 sin cambios).
4. `npm run build` → emite `dist/src/risk/*` (mismos 2 errores ajenos).
5. Regresión existente: `python sample-fixture.py pipe-out eventos_historicos.csv fx.json` + `node test/risk/risk-regression.cjs dist/src/risk/risk-engine.js fx.json` → rRef 0.4974842222222219, eRef 11, maxEventosZona 15, bajo 408 / medio 315 / alto 121 / crítico 66, personas 1263 / 1742 / 899 / 656. **Coincide con lo reportado por codex-risk.**
6. Integración Postgres 15 (001 + 002 aplicados dos veces; edición cargada como `IngestasService.crear` desde la salida del pipeline; adaptadores Pg reales):
   - sin edición publicada → `409 NO_PUBLISHED_EDITION`; publicada sin cálculo → `503 RISK_UNAVAILABLE`
   - `computeIngestion` (≈2–3 s) → `{propertyCount: 910, rRef: 0.49748…, eRef: 11, low 408, medium 315, high 121, critical 66}`; repetido: 910 filas, 0 borradas, 1 calibración
   - `risk_result` por nivel (inmuebles/personas): critical 66/656, high 121/899, medium 315/1742, low 408/1263
   - `GET /properties?level=critical&hazardType=landslide&limit=5` → total 25, rangos 3, 8, 11, 17, 18 + `nextCursor`; página 2 → 21, 25, 28, 29, 31
   - ficha INM-00786: score 100, sin recortar 118,20, 12 aportes, `referenceScore + Σ aportes = 100.00000000000001`, 15 variables
   - simulación VF×0,9 → 100 → 100 (sin recortar 118,20 → 109,32); E=0 → 0, `levelDrops: true`; factor 1,5 → `400 VALIDATION_ERROR`; inmueble inexistente → `404 NOT_FOUND`
   - `results.csv` → 911 líneas, cabecera `id_inmueble,puntaje,nivel,posicion,…`, niveles en español
   - calibración guardada con otra revisión → `409 INCONSISTENT_RISK_PROFILE`
   - Arranque DI de Nest (`DbModule + RiskModule`): `RiskService` resuelto y `computeIngestion` devuelve la misma distribución.
