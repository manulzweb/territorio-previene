# NAMING · equivalencias español → inglés (contrato v1.0.0)

**Dueño:** `claude-contract` · **Fuente de verdad:** [`docs/contracts/openapi.yaml`](../contracts/openapi.yaml) v1.0.0 · **Fecha:** 2026-12-09

Regla del proyecto: todo el código va en inglés (identificadores, archivos, carpetas, endpoints, esquemas, tablas, columnas, enums, pruebas, logs y commits). Los textos que ve la persona usuaria siguen en español. Los documentos SDD pueden seguir en español.

Si un nombre no está en esta tabla, se elige con las mismas convenciones y se **añade aquí** (append) antes de usarlo.

## 1. Convenciones

| Ámbito | Convención | Ejemplo |
|---|---|---|
| Rutas HTTP | inglés, plural, `kebab-case` | `/layers/rain-stations` |
| Parámetros de ruta | `camelCase` con sufijo `Id` | `{propertyId}`, `{zoneId}` |
| Propiedades JSON (también `properties` de GeoJSON) | `camelCase` | `propertyId`, `hazardType` |
| Valores de enum | `snake_case` en inglés | `monitor_control`, `sent_simulated` |
| Códigos de error | `UPPER_SNAKE_CASE` en `Error.code`; `Error.message` en español | `JUSTIFICATION_REQUIRED` |
| Tablas y columnas SQL | `snake_case` en inglés, tablas en singular | `risk_result.property_id` |
| Archivos y carpetas TS | inglés, `kebab-case` o `nombre.rol.ts` de Nest | `api/src/ingestions/ingestions.service.ts` |
| Python | `snake_case`, paquete en inglés | `territory.pipeline` |
| Datos de entrada del reto | **no se renombran** (ver §8) | `id_inmueble`, `inmuebles.csv` |

## 2. Roles

| Español | Inglés | Nota |
|---|---|---|
| `admin` | `admin` | — |
| `planificador` | `planner` | — |
| `campo` | `field` | Usuario de campo con zona asignada |
| `familia` | `family` | — |
| `publico` (visitante anónimo) | `public` | No es un rol de usuario: `@AllowAnonymous` |

Better Auth guarda el rol en `user.role`. Hay que migrar los valores existentes (`UPDATE "user" SET role = 'planner' WHERE role = 'planificador'`, etc.) a la vez que `api/src/auth/roles.ts`.

## 3. Enums

| Concepto | Español | Inglés |
|---|---|---|
| Nivel de riesgo (`RiskLevel`) | `bajo`, `medio`, `alto`, `critico` | `low`, `medium`, `high`, `critical` |
| Nivel de amenaza (dato fuente `nivel_amenaza`) | `baja`, `media`, `alta` | `low`, `medium`, `high` |
| Tipo de amenaza (`HazardType`) | `inundacion`, `deslizamiento`, `incendio_forestal` | `flood`, `landslide`, `wildfire` |
| Medida (`Measure`) | `reubicar`, `mitigar`, `vigilar_controlar`, `comunicar` | `relocate`, `mitigate`, `monitor_control`, `communicate` |
| Procedencia (`Provenance`) | `sintetico_reto`, `abierto_externo`, `calculado`, `escenario_proyectado`, `simulacion_notificacion` | `synthetic_challenge`, `open_external`, `calculated`, `projected_scenario`, `notification_simulation` |
| Estado de ingesta (`IngestionStatus`) | `borrador`, `en_revision`, `publicada`, `reemplazada`, `rechazada`, `fallida` | `draft`, `in_review`, `published`, `replaced`, `rejected`, `failed` |
| Canal | `sms`, `whatsapp` | `sms`, `whatsapp` |
| Tipo de notificación | `alerta_zona`, `mensaje_hogares` | `zone_alert`, `household_message` |
| Estado de notificación | `borrador`, `aprobada`, `enviada_simulada`, `fallida` | `draft`, `approved`, `sent_simulated`, `failed` |
| Estado de visita | `pendiente`, `realizada` | `pending`, `done` |
| Naturaleza de variable | `observado`, `estimado`, `imputado` | `observed`, `estimated`, `imputed` |
| Elemento de zona | `zona`, `cauce` | `zone`, `watercourse` |
| Nivel territorial público | `zona`, `barrio` | `zone`, `neighborhood` |
| Tabla de error de ingesta | `inmuebles`, `hogares` | `properties`, `households` |
| Etiqueta what-if por inmueble | `escenario_simulado` | `simulated_scenario` |
| Etiqueta simulación del plan | `simulacion_hipotetica` (backend) / `escenario_proyectado` (frontend 0.4.0) | `hypothetical_simulation` |
| Efecto de medida | `exposicion_cero`, `amenaza_reducida`, `vulnerabilidad_fisica_reducida` | `zero_exposure`, `reduced_hazard`, `reduced_physical_vulnerability` |
| Escenario de sensibilidad | `optimista`, `base`, `conservador` | `optimistic`, `base`, `conservative` |
| Modo de la app | `simulation`, `production` | sin cambio |
| Identificadores de método | `OFICIAL-1`, `PLAN-1` | sin cambio (son valores, no identificadores de código) |

Banderas (`flags`): valores en `snake_case` inglés, p. ej. `dato_imputado` → `imputed_data`, `construccion_nueva_sin_visita` → `new_construction_unvisited`, `coordenada_corregida` → `coordinates_corrected`, `barrio_normalizado` → `neighborhood_normalized`. codex-risk publica la lista completa en su log.

## 4. Endpoints

Base `/api`. Columna *Dueño*: agente que implementa la ruta.

| Antes (0.4.0 / código) | v1.0.0 | operationId | Dueño |
|---|---|---|---|
| `GET /health` | `GET /health` | `getHealth` | claude-backend |
| `GET /config` | `GET /config` | `getConfig` | claude-backend |
| `GET /me` | `GET /me` | `getCurrentSession` | claude-backend |
| `POST /ingestas` (multipart `inmuebles`, `hogares`, `zonas`) | `POST /ingestions` (multipart `properties`, `households`, `zones`) | `createIngestion` | claude-backend |
| `GET /ingestas` | `GET /ingestions` | `listIngestions` | claude-backend |
| `GET /ingestas/{id}` | `GET /ingestions/{ingestionId}` | `getIngestion` | claude-backend |
| `GET /ingestas/{id}/errores` | `GET /ingestions/{ingestionId}/errors` | `getIngestionErrors` | claude-backend |
| `POST /ingestas/{id}/publicar` | `POST /ingestions/{ingestionId}/publish` | `publishIngestion` | claude-backend |
| `POST /ingestas/{id}/rechazar` | `POST /ingestions/{ingestionId}/reject` | `rejectIngestion` | claude-backend |
| `POST /ingestas/{id}/restaurar` (solo en código) | `POST /ingestions/{ingestionId}/restore` | `restoreIngestion` | claude-backend |
| `GET /admin/kpis` | `GET /admin/kpis` | `getAdminKpis` | claude-backend |
| `GET /inmuebles` | `GET /properties` | `listProperties` | codex-risk |
| `GET /inmuebles/{id}` | `GET /properties/{propertyId}` | `getProperty` | codex-risk |
| `POST /inmuebles/{id}/simulacion` | `POST /properties/{propertyId}/simulation` | `simulateProperty` | codex-risk |
| `GET /resultados.csv` | `GET /results.csv` | `downloadRiskResultsCsv` | codex-risk |
| `GET /zonas` | `GET /zones` | `listZones` | sin dueño |
| `GET /capas/estaciones-lluvia` | `GET /layers/rain-stations` | `getRainStationsLayer` | codex-api-bonus |
| `GET /capas/eventos-historicos` | `GET /layers/historical-events` | `getHistoricalEventsLayer` | codex-api-bonus |
| `GET /alertas` | `GET /alerts` | `listRainAlerts` | codex-api-bonus |
| `GET /plan` | `GET /plan` | `listPlanZones` | claude-plan |
| `GET /plan/resumen` (solo en código) | `GET /plan/summary` | `getPlanSummary` | claude-plan |
| `GET /plan.csv` (solo en código) | `GET /plan.csv` | `downloadPlanCsv` | claude-plan |
| `GET /plan/:idZona` (solo en código) | `GET /plan/{zoneId}` | `getPlanZone` | claude-plan |
| `POST /simulaciones` | `POST /simulations` | `simulatePlan` | claude-plan |
| `GET /indicadores` | `GET /indicators` | `getIndicators` | sin dueño |
| `GET /publico/agregados?nivelTerritorial=` | `GET /public/aggregates?territorialLevel=` | `getPublicAggregates` | sin dueño |
| `GET /usuarios` / `POST /usuarios` | `GET /users` / `POST /users` | `listUsers` / `createUser` | claude-backend |
| `POST /usuarios/{id}/desactivar` | `POST /users/{userId}/deactivate` | `deactivateUser` | claude-backend |
| `POST /usuarios/{id}/restaurar` | `POST /users/{userId}/restore` | `restoreUser` | claude-backend |
| `PUT /campo/{usuarioId}/zona` | `PUT /users/{userId}/zone` | `assignFieldZone` | claude-backend |
| `GET /visitas` / `POST /visitas` | `GET /visits` / `POST /visits` | `listVisits` / `createVisit` | sin dueño |
| `POST /hogares/{id}/invitacion` | `POST /households/{householdId}/invitation` | `createFamilyInvitation` | codex-api-bonus |
| `POST /invitaciones/{token}/registro` | `POST /invitations/{token}/signup` | `signupWithInvitation` | codex-api-bonus |
| `GET /familia/ficha` | `GET /family/profile` | `getFamilyProfile` | codex-api-bonus |
| `POST /familia/consentimiento` | `POST /family/consent` | `updateFamilyConsent` | codex-api-bonus |
| `GET /notificaciones` / `POST /notificaciones` | `GET /notifications` / `POST /notifications` | `listNotifications` / `createNotificationDraft` | codex-api-bonus |
| `POST /notificaciones/{id}/aprobar` | `POST /notifications/{notificationId}/approve` | `approveNotification` | codex-api-bonus |
| `GET /admin/ping`, `GET /planificador/ping` | `GET /admin/ping`, `GET /planner/ping` | (solo pruebas RBAC, fuera del contrato) | claude-backend |

Parámetros de consulta de `GET /properties`: `localidad` → `locality`, `barrio` → `neighborhood`, `zona` → `zoneId`, `amenaza` → `hazardType`, `nivel` → `level`, `limite` → `limit`, `cursor` → `cursor`.

## 5. Esquemas

| 0.4.0 | v1.0.0 |
|---|---|
| `Nivel` | `RiskLevel` |
| `Rol` | `Role` |
| `Amenaza` | `HazardType` |
| `Medida` | `Measure` |
| `Procedencia` | `Provenance` |
| `Error {codigo, mensaje}` | `Error {code, message, details}` + `ErrorCode` |
| `Sesion` | `Session` |
| `Config` | `Config` |
| `ReporteCalidad` | `QualityReport` |
| `Ingesta` | `Ingestion` (+ `IngestionStatus`) |
| `ErroresIngesta` | `IngestionErrors` |
| (cuerpos en línea de publicar/rechazar) | `PublishRequest`, `RejectRequest` |
| `AdminKpis` | `AdminKpis` |
| `ResultadoRiesgo` | `RiskResult` (+ `RiskComponents`) |
| `PuntoGeometria` | `PointGeometry` |
| `InmuebleProps` | `PropertyFeatureProps` |
| `InmuebleCollection` | `PropertyCollection` |
| `InmuebleFicha` | `PropertyDetail` |
| `SimulacionInmuebleRequest` | `PropertySimulationRequest` |
| `SimulacionInmuebleResultado` | `PropertySimulationResult` |
| `ZonaProps` | `ZoneFeatureProps` |
| `ZonasCollection` | `ZoneCollection` |
| `CapaPuntos` | `PointLayer` |
| `AlertaLluvia` | `RainAlert` |
| `ConteoNivel` | `LevelCounts` |
| `Vulnerables` / `VulnerablesCriticos` | `VulnerablePeople` |
| `Indicadores` | `Indicators` |
| `MetaReduccion` | `ReductionTarget` |
| `PlanZona` | `PlanZone` |
| `PlanZonaDetalle` (código) | `PlanZoneDetail` |
| `InmuebleEnPlan` (código) | `PlanProperty` |
| `ResumenPlan` (código) | `PlanSummary` |
| `ReglaAplicada` (código) | `AppliedRule` |
| `EscenarioSensibilidad` (código) | `SensitivityScenario` |
| `CostoZona`, `LineaCosto` (código) | `ZoneCost`, `CostLine` |
| `Coeficientes` (código) | `RiskFactors` |
| supuestos de `ResultadoPlan` (código) | `PlanAssumptions` |
| `SimulacionPlanResultado` (0.4.0) / `ResultadoPlan` (código) | `PlanSimulationResult` |
| `SolicitudSimulacion` (código) | `PlanSimulationRequest` |
| `PublicoAgregados` | `PublicAggregates` |
| `Visita` | `Visit` (+ `NewVisit`) |
| (sin esquema) usuarios | `User`, `NewUser`, `ZoneAssignment` |
| (sin esquema) invitación | `Invitation`, `FamilySignupRequest` |
| `FamiliaFicha` | `FamilyProfile` |
| (cuerpo en línea de consentimiento) | `ConsentRequest` |
| `NotificacionNueva` | `NewNotification` |
| `Notificacion` | `Notification` |

## 6. Campos JSON

Mismo significado en todos los esquemas donde aparecen.

| Español | Inglés |
|---|---|
| `id_inmueble` | `propertyId` |
| `id_zona` / `idZona` | `zoneId` |
| `id_hogar` | `householdId` |
| `id_estacion` | `stationId` |
| `nombre_zona` | `zoneName` |
| `puntaje` | `score` |
| `nivel` | `level` |
| `posicion` | `rank` |
| `componentes {A, VF, VS, E}` | `components {hazard, physicalVulnerability, socialVulnerability, exposure}` |
| `aportes [{variable, aporte}]` | `contributions [{variable, contribution}]` |
| `banderas` | `flags` |
| `methodId` | `methodId` |
| `barrio` | `neighborhood` |
| `localidad` | `locality` |
| `tipo_amenaza` | `hazardType` |
| `nivel_amenaza` | `hazardLevel` |
| `personas` | `people` (en conteos de plan: `peopleCount`) |
| `inmuebles` (conteo) | `propertyCount` |
| `direccion_aprox` | `approxAddress` |
| `menores_5` / `menores5` | `childrenUnder5` |
| `adultos_mayores` / `adultosMayores` | `olderAdults` |
| `personas_discapacidad` / `discapacidad` | `peopleWithDisability` |
| `variables [{nombre, valor, naturaleza}]` | `variables [{name, value, nature}]` |
| `cambios {coef_A, coef_VF, coef_VS, coef_E}` (what-if) | `factors {hazard, physicalVulnerability, socialVulnerability, exposure}` |
| `coeficientes {A, VF}` (plan) | `factors {hazard, physicalVulnerability}` |
| `puntajeAntes` / `puntajeDespues` | `scoreBefore` / `scoreAfter` |
| `nivelAntes` / `nivelDespues` | `levelBefore` / `levelAfter` |
| `componentesDespues` | `componentsAfter` |
| `etiqueta` | `label` |
| `umbral_lluvia_mm_h` | `rainThresholdMmH` |
| `umbral_mm_h` / `pico_mm_h` | `thresholdMmH` / `peakMmH` |
| `fechaPico` | `peakAt` |
| `superaciones` | `exceedances` |
| `activa` | `active` |
| `elemento` | `element` |
| `inmueblesPorNivel` / `personasPorNivel` | `propertiesByLevel` / `peopleByLevel` |
| `vulnerablesEnCritico` | `vulnerableInCritical` |
| `metaReduccion` / `meta` | `reductionTarget` / `target` |
| `criticosAntes` / `criticosDespues` | `criticalBefore` / `criticalAfter` |
| `criticosQueBajan` | `criticalLowered` |
| `inmueblesQueBajan` | `propertiesLowered` |
| `personasQueBajan` | `peopleLowered` |
| `inmueblesQueBajanPorMitigacion` / `…PorReubicacion` | `propertiesLoweredByMitigation` / `…ByRelocation` |
| `personasCriticasAntes` / `…Despues` | `criticalPeopleBefore` / `criticalPeopleAfter` |
| `vulnerablesCriticoAntes` / `…Despues` | `vulnerableCriticalBefore` / `vulnerableCriticalAfter` |
| `antes` / `despues` (conteos por nivel) | `levelCountsBefore` / `levelCountsAfter` |
| `supuestos` | `assumptions` |
| `prioridad` | `priority` |
| `indicePrioridad` | `priorityIndex` |
| `medida` / `medidaPrincipal` / `medidas` | `measure` / `mainMeasure` / `measures` |
| `regla` / `reglas` | `rule` / `rules` |
| `orden` | `order` |
| `bajaDeNivel` | `levelDrops` |
| `riesgoFisicoPersiste` | `physicalRiskPersists` |
| `inmueblesAltosCriticos` / `proporcionAltosCriticos` | `highCriticalProperties` / `highCriticalShare` |
| `sensibilidad` | `sensitivity` |
| `costo` / `totalConocidoCop` / `completo` / `lineas` | `cost` / `knownTotalCop` / `complete` / `lines` |
| `concepto` / `cantidad` / `unidad` / `costoUnitarioCop` / `subtotalCop` / `nota` | `item` / `quantity` / `unit` / `unitCostCop` / `subtotalCop` / `note` |
| `hogaresComunicables` | `reachableHouseholds` |
| `visitasTecnicas` | `technicalVisits` |
| `cantidadesObra {metrosLineales, hectareas}` | `workQuantities {linearMeters, hectares}` |
| `zonas` (filtro de simulación) | `zoneIds` |
| `planId` / `ingestaId` | `planId` / `ingestionId` |
| `estado` | `status` |
| `creadaPor` / `creadaEn` / `publicadaEn` / `aprobadaEn` | `createdBy` / `createdAt` / `publishedAt` / `approvedAt` |
| `reporte` / `resumen` / `pasos` | `report` / `summary` / `steps` |
| `paso` / `nombre` / `regla` / `afectados` / `filas_despues` | `step` / `name` / `rule` / `affected` / `rowsAfter` |
| `inmuebles_recibidos` / `inmuebles_validos` | `propertiesReceived` / `propertiesValid` |
| `duplicados` / `coordenadas_corregidas` / `barrios_normalizados` / `vacios_tratados` | `duplicates` / `coordinatesCorrected` / `neighborhoodsNormalized` / `blanksHandled` |
| `construcciones_2026` / `construcciones_2026_sin_visita` | `newConstructions2026` / `newConstructions2026Unvisited` |
| `registros [{id, tabla, problema, campos}]` | `records [{id, table, problem, fields}]` |
| `confirmar` / `justificacion` / `motivo` | `confirm` / `justification` / `reason` |
| `calidad` / `edicion` / `pendiente` / `ultimaCarga` / `imputadosPct` | `quality` / `edition` / `pending` / `lastUploadAt` / `imputedPct` |
| `edicionPublicadaId` | `publishedIngestionId` |
| `rol` | `role` |
| `nivelTerritorial` / `unidades` / `codigo` / `nombre` / `recomendaciones` / `alertaActiva` / `geometria` | `territorialLevel` / `units` / `code` / `name` / `recommendations` / `activeAlert` / `geometry` |
| `motivo` (visita) | `reason` |
| `queHacer` | `whatToDo` |
| `aceptaNotificaciones` / `acepta_notificaciones` | `acceptsNotifications` |
| `canal` / `acepta` | `channel` / `accepted` |
| `actualizadaEn` | `updatedAt` |
| `mensaje` / `tipo` | `message` / `type` |
| `hogaresTotal` / `hogaresElegibles` | `householdsTotal` / `householdsEligible` |
| `procedencia` | `provenance` |

## 7. Códigos de error

| Antes | v1.0.0 | HTTP |
|---|---|---|
| `{codigo, mensaje}` | `{code, message, details?}` | — |
| `PIPELINE_FALLO` | `PIPELINE_FAILED` | 422 |
| `JUSTIFICACION_REQUERIDA` | `JUSTIFICATION_REQUIRED` | 422 |
| `SIN_EDICION_PUBLICADA` | `NO_PUBLISHED_EDITION` | 409 |
| `PERFIL_RIESGO_INCONSISTENTE` | `INCONSISTENT_RISK_PROFILE` | 409 |
| `RIESGO_NO_DISPONIBLE` | `RISK_UNAVAILABLE` | 503 |
| `FORBIDDEN` | `FORBIDDEN` | 403 |
| (nuevos) | `VALIDATION_ERROR` 400, `UNAUTHORIZED` 401, `NOT_FOUND` 404, `CONFLICT` 409, `INVITATION_EXPIRED` 410, `CANNOT_DEACTIVATE_ADMIN` 403 | — |

Extras del error (p. ej. `ingestaId`, `problemasGraves`) van dentro de `details` en inglés: `details.ingestionId`, `details.severeIssues`.

## 8. Datos de entrada del reto (no se renombran)

Los archivos del sample oficial (`inmuebles.csv`, `hogares.csv`, `zonas_amenaza.geojson`, `estaciones_lluvia.csv`, `eventos_historicos.csv`, `lluvia_horaria_sep2026.csv`, `costos_referencia.csv`) son **datos**, no código: sus nombres y columnas se leen tal cual. La traducción ocurre **una sola vez, en la frontera**:

- **Pipeline Python** (`api/pipeline/`): lee columnas en español y escribe las salidas limpias con columnas en inglés (`properties_clean.csv`, `households_clean.csv`, `quality_report.json`).
- **Ingesta Nest** (`api/src/ingestions/`): inserta en tablas con columnas en inglés; `property.data` / `household.data` (jsonb) guardan la fila limpia con **claves en inglés**.
- Ningún otro módulo (risk, plan, alerts, frontend) vuelve a ver nombres en español.

### 8.1 `inmuebles.csv` → tabla `property` / modelo `Property`

| Columna fuente | Inglés (columna SQL o clave en `data`) | Propiedad JSON |
|---|---|---|
| `id_inmueble` | `property_id` | `propertyId` |
| `codigo_predial` | `cadastral_code` | `cadastralCode` |
| `direccion_aprox` | `approx_address` | `approxAddress` |
| `barrio` | `neighborhood` | `neighborhood` |
| `localidad` | `locality` | `locality` |
| `latitud` / `longitud` | `latitude` / `longitude` | `lat` / `lon` (y GeoJSON) |
| `id_zona` | `zone_id` | `zoneId` |
| `tipo_amenaza` | `hazard_type` | `hazardType` |
| `fuente_amenaza` | `hazard_source` | `hazardSource` |
| `nivel_amenaza` | `hazard_level` | `hazardLevel` |
| `distancia_cauce_m` | `watercourse_distance_m` | `watercourseDistanceM` |
| `distancia_vegetacion_m` | `vegetation_distance_m` | `vegetationDistanceM` |
| `pendiente_terreno_pct` | `slope_pct` | `slopePct` |
| `uso` | `land_use` | `landUse` |
| `estrato` | `socioeconomic_stratum` | `socioeconomicStratum` |
| `tipo_ocupacion` | `occupancy_type` | `occupancyType` |
| `material_predominante` | `main_material` | `mainMaterial` |
| `num_pisos` | `floors` | `floors` |
| `anio_construccion_aprox` | `approx_build_year` | `approxBuildYear` |
| `estado_estructural` | `structural_condition` | `structuralCondition` |
| `area_construida_m2` | `built_area_m2` | `builtAreaM2` |
| `tiene_alcantarillado` | `has_sewerage` | `hasSewerage` |
| `tiene_muro_contencion` | `has_retaining_wall` | `hasRetainingWall` |
| `eventos_previos` | `previous_events` | `previousEvents` |
| `fecha_ultimo_evento` | `last_event_date` | `lastEventDate` |
| `num_hogares` | `household_count` | `householdCount` |
| `num_personas` | `people_count` | `people` |
| `menores_5` | `children_under_5` | `childrenUnder5` |
| `adultos_mayores` | `older_adults` | `olderAdults` |
| `personas_discapacidad` | `people_with_disability` | `peopleWithDisability` |
| `avaluo_catastral_cop` | `cadastral_value_cop` | `cadastralValueCop` |
| `fecha_ultima_visita` | `last_visit_date` | `lastVisitDate` |
| *(pipeline)* `coordenada_corregida` | `coordinates_corrected` | flag `coordinates_corrected` |
| *(pipeline)* `barrio_normalizado` | `neighborhood_normalized` | flag `neighborhood_normalized` |
| *(pipeline)* `barrio_original` | `original_neighborhood` | `originalNeighborhood` |
| *(pipeline)* `material_imputado` | `material_imputed` | flag `material_imputed` |
| *(pipeline)* `estado_imputado` | `condition_imputed` | flag `condition_imputed` |
| *(pipeline)* `dato_imputado` | `is_imputed` | flag `imputed_data` |
| *(pipeline)* `construccion_nueva` | `new_construction` | flag `new_construction` |
| *(pipeline)* `construccion_nueva_sin_visita` | `new_construction_unvisited` | flag `new_construction_unvisited` |

### 8.2 `hogares.csv` → tabla `household`

| Columna fuente | Inglés |
|---|---|
| `id_hogar` | `household_id` |
| `id_inmueble` | `property_id` |
| `num_personas` | `people_count` |
| `menores_5` / `adultos_mayores` / `personas_discapacidad` | `children_under_5` / `older_adults` / `people_with_disability` |
| `jefe_hogar_sexo` | `head_sex` |
| `jefe_hogar_rango_edad` | `head_age_range` |
| `grupo_sisben` | `sisben_group` |
| `tenencia` | `tenure` |
| `canal_contacto_preferido` | `preferred_contact_channel` |
| `telefono_enmascarado` | `masked_phone` |
| `acepta_notificaciones` | `accepts_notifications` |

### 8.3 `zonas_amenaza.geojson` (properties) → tabla `zone_feature`

`id_zona` → `zoneId`, `nombre_zona` → `zoneName`, `tipo_amenaza` → `hazardType`, `fuente` → `hazardSource`, `localidad` → `locality`, `barrios` → `neighborhoods` (lista), `umbral_lluvia_mm_h` → `rainThresholdMmH`, `nivel_amenaza` → `hazardLevel`, `elemento` → `element`. La ingesta guarda el `feature` con las claves ya traducidas.

### 8.4 Otros archivos de contexto

| Archivo | Columnas fuente → inglés |
|---|---|
| `estaciones_lluvia.csv` | `id_estacion` → `stationId`, `nombre` → `name`, `latitud`/`longitud` → geometría, `zonas_cubiertas` → `coveredZoneIds` (lista) |
| `eventos_historicos.csv` | `id_evento` → `eventId`, `fecha` → `date`, `tipo_evento` → `eventType`, `id_zona` → `zoneId`, `barrio` → `neighborhood`, `lluvia_mm_24h` → `rainMm24h`, `viviendas_afectadas` → `homesAffected`, `viviendas_destruidas` → `homesDestroyed`, `personas_afectadas` → `peopleAffected`, `personas_heridas` → `peopleInjured`, `atendido_por` → `respondedBy` |
| `lluvia_horaria_sep2026.csv` | `id_estacion` → `stationId`, `fecha_hora` → `measuredAt`, `lluvia_mm` → `rainMm` |
| `costos_referencia.csv` | `intervencion` → `intervention`, `unidad` → `unit`, `costo_referencia_cop` → `referenceCostCop` |

### 8.5 Valores categóricos

- **Con enum en el contrato** se traducen al ingerir: `tipo_amenaza` (`inundacion` → `flood`, `deslizamiento` → `landslide`, `incendio_forestal` → `wildfire`), `nivel_amenaza` (`baja`/`media`/`alta` → `low`/`medium`/`high`), booleanos `True`/`False` → `true`/`false`.
- **Sin enum** (texto que se muestra en la UI) se conservan tal cual: `material_predominante`, `estado_estructural`, `tipo_ocupacion`, `uso`, `grupo_sisben`, `tenencia`, `canal_contacto_preferido`, `fuente_amenaza`, `tipo_evento`, `atendido_por`, nombres de barrio y zona. El valor `"Sin dato"` se mantiene y además marca `is_imputed`. Si el código necesita compararlos, usa claves internas en inglés (p. ej. perfil de riesgo: `tenure.owned` ← `Propia`, `tenure.rented` ← `Arriendo`, `tenure.family_ceded` ← `Familiar/cedida`, `tenure.untitled_possession` ← `Posesión sin título`; `structuralCondition.good|fair|poor|unknown` ← `Bueno|Regular|Malo|Sin dato`; `occupancyType.formal|informal`), mapeadas en un único archivo por módulo.

### 8.6 Entregables con formato del reto

`GET /results.csv` conserva la cabecera oficial del entregable 2: `id_inmueble,puntaje,nivel,posicion`, y los niveles en español (`bajo`, `medio`, `alto`, `critico`), porque es un archivo de datos que exige el reto, no código. Igual para las columnas de `plan.csv` (entregable 3), que se documentan en el log de claude-plan.

## 9. Base de datos

| Tabla antes | Tabla v1.0.0 |
|---|---|
| `ingesta` | `ingestion` |
| `inmueble` | `property` |
| `hogar` | `household` |
| `zona_elemento` | `zone_feature` |
| `auditoria` | `audit_log` |
| `resultado_riesgo` | `risk_result` |
| `familia_invitacion` | `family_invitation` |
| `familia_vinculo` | `family_link` |
| `familia_consentimiento` | `family_consent` |
| `notificacion` | `notification` |
| *(nueva, 008)* asignación de zona de campo | `field_assignment` |
| *(nueva, 008)* visita de campo / foto | `field_visit` / `field_visit_photo` |
| *(nueva, 008)* aviso de privacidad Ley 1581 | `consent_policy` |
| *(nueva, 008)* registro de consentimiento (solo inserción) | `consent_record` |

| Columna antes | Columna v1.0.0 |
|---|---|
| `ingesta_id` | `ingestion_id` |
| `estado` | `status` (valores en inglés, §3) |
| `creada_por` / `creado_en` / `creada_en` | `created_by` / `created_at` / `created_at` |
| `publicada_en` / `aprobada_en` / `actualizado_en` / `vence_en` | `published_at` / `approved_at` / `updated_at` / `expires_at` |
| `motivo_rechazo` / `justificacion` / `error` | `rejection_reason` / `justification` / `error` |
| `reporte` / `archivos` / `datos` / `detalle` | `report` / `files` / `data` / `details` |
| `id_inmueble` / `id_hogar` / `id_zona` | `property_id` / `household_id` / `zone_id` |
| `tipo_amenaza` / `nivel_amenaza` | `hazard_type` / `hazard_level` |
| `barrio` / `localidad` / `latitud` / `longitud` | `neighborhood` / `locality` / `latitude` / `longitude` |
| `num_personas` | `people_count` |
| `coordenada_corregida` / `barrio_normalizado` / `dato_imputado` | `coordinates_corrected` / `neighborhood_normalized` / `is_imputed` |
| `construccion_nueva` / `construccion_nueva_sin_visita` | `new_construction` / `new_construction_unvisited` |
| `acepta_notificaciones` | `accepts_notifications` |
| `geometria_tipo` / `feature` | `geometry_type` / `feature` |
| `actor_id` / `accion` | `actor_id` / `action` |
| `method_id` / `puntaje` / `nivel` / `posicion` | `method_id` / `score` / `level` / `rank` |
| `componentes` / `aportes` / `banderas` | `components` / `contributions` / `flags` |
| `token_hash` / `usos_restantes` / `desactivado_por` / `usuario_id` | `token_hash` / `remaining_uses` / `deactivated_by` / `user_id` |
| `canal` / `acepta` | `channel` / `accepted` |
| `nombre_zona` / `tipo` / `mensaje` | `zone_name` / `type` / `message` |
| `hogares_total` / `hogares_elegibles` | `households_total` / `households_eligible` |
| `procedencia` | `provenance` |
| `deleted_at` | `deleted_at` |

Índices: `ingesta_una_publicada` → `ingestion_single_published`, `inmueble_zona` → `property_zone_idx`, `zona_elemento_ingesta` → `zone_feature_ingestion_idx`. Archivos SQL: `001_ediciones.sql` → `001_ingestions.sql`, `002_riesgo.sql` → `002_risk.sql`, `003_bonos.sql` → `003_bonus.sql`. Como el proyecto aún no tiene datos productivos, se recomienda recrear el esquema en inglés en lugar de escribir migraciones `ALTER … RENAME`.

Interfaz entre módulos: `RiskService.calcularEdicion(ingestaId)` → `RiskService.computeIngestion(ingestionId)`.

## 10. Carpetas y archivos

| Antes | v1.0.0 | Dueño |
|---|---|---|
| `api/src/ingestas/` (`ingestas.controller.ts`, `ingestas.service.ts`, `pipeline.runner.ts`) | `api/src/ingestions/` (`ingestions.controller.ts`, `ingestions.service.ts`, `pipeline.runner.ts`) | claude-backend |
| `api/src/me.controller.ts` | sin cambio | claude-backend |
| `api/src/risk/` | sin cambio (revisar identificadores en español: `edicionId`, `puntaje`, `aportes`…) | codex-risk |
| `api/src/plan/tipos.ts` | `api/src/plan/types.ts` | claude-plan |
| `api/src/plan/reglas.ts` | `api/src/plan/rules.ts` | claude-plan |
| `api/src/plan/simulacion.ts` | `api/src/plan/simulation.ts` | claude-plan |
| `api/src/plan/costos.ts` | `api/src/plan/costs.ts` | claude-plan |
| `api/src/plan/riesgo.port.ts` | `api/src/plan/risk.port.ts` | claude-plan |
| `api/src/plan/pg-riesgo.adapter.ts` | `api/src/plan/pg-risk.adapter.ts` | claude-plan |
| `api/src/plan/{config,plan.*}.ts` | sin cambio de nombre | claude-plan |
| `api/src/alertas/` (`alertas.controller.ts`, `lluvia.ts`) | `api/src/alerts/` (`alerts.controller.ts`, `rain.ts`) | codex-api-bonus |
| `api/src/notificaciones/` | `api/src/notifications/` | codex-api-bonus |
| `api/src/familia/` | `api/src/family/` | codex-api-bonus |
| `api/test/plan/`, `api/test/risk/` | sin cambio | — |
| `api/pipeline/src/territorio/` | `api/pipeline/src/territory/` (`python -m territory.pipeline`) | claude-backend |
| `web/src/features/territorio/` | `web/src/features/territory/` | claude-frontend |
| `web/src/features/publico/` | `web/src/features/public/` | claude-frontend |
| `web/src/features/campo/` | `web/src/features/field/` | claude-frontend |
| `web/src/features/auth/FamiliaPage.tsx` | `web/src/features/family/FamilyPage.tsx` | claude-frontend |
| `web/src/features/plan/{PlanPage,SimulacionPage,IndicadoresPage}.tsx` | `PlanPage.tsx`, `SimulationPage.tsx`, `IndicatorsPage.tsx` | claude-frontend |
| `web/src/features/territorio/components/InmuebleDrawer.tsx` | `web/src/features/territory/components/PropertyDrawer.tsx` | claude-frontend |
| `web/src/features/territorio/queries/{inmuebles,simulacion}.ts` | `queries/{properties,simulation}.ts` | claude-frontend |
| `web/src/features/auth/useSesion.ts` | `useSession.ts` | claude-frontend |

Rutas de la SPA (URLs que ve la persona usuaria) pueden seguir en español; los componentes y archivos no.

## 11. Cambios de comportamiento respecto a 0.4.0 (revisar al migrar)

1. `POST /family/consent` recibe `{channel, accepted}` (decisión del 2026-12-09); `FamilyProfile` añade `consents[]` por canal.
2. `POST /simulations` devuelve el plan recalculado del backend (`PlanSimulationResult`: `zones`, `summary`, `assumptions`) con etiqueta `hypothetical_simulation`; `levelCountsBefore/After` y `changes` quedan opcionales para la vista del frontend. El frontend debe dejar de esperar `escenario_proyectado`.
3. `ReductionTarget` une la meta del frontend (`criticalLowered`) con la del backend (`propertiesLowered`, desglose por mitigación y reubicación, personas críticas).
4. El estado inicial de una ingesta es `in_review` (lo que hace el backend); `draft` se conserva en el enum.
5. Rutas nuevas en el contrato que ya existían en código: `/health`, `/ingestions/{id}/restore`, `/plan/summary`, `/plan.csv`, `/plan/{zoneId}`.
6. `PUT /campo/{usuarioId}/zona` pasa a `PUT /users/{userId}/zone`.

## 12. Nombres internos de `api/src/plan/` (claude-plan, 2026-12-09)
| Antes (código) | v1.0.0 |
|---|---|
| `InmuebleRiesgo` / `EdicionRiesgo` / `PerfilRiesgo` (cortes `{medio,alto,critico}`) | `PropertyRisk` / `RiskEdition` / `RiskProfile` (`cuts {medium,high,critical}`) |
| `ConfigPlan` / `CONFIG_PLAN_1` | `PlanConfig` / `PLAN_1_CONFIG` |
| `AsignacionInmueble` / `Efecto` | `MeasureAssignment` / `Effect` |
| `ResultadoSimulacionInmueble` | `PropertySimulation` |
| `CostoReferencia` / `CantidadesObra` / `OpcionesPlan` | `CostReference` / `WorkQuantities` / `PlanOptions` |
| `RiesgoPort` / `RIESGO_PORT` / `RiesgoNoDisponibleError` / `edicionVigente()` | `RiskPort` / `RISK_PORT` / `RiskUnavailableError` / `publishedEdition()` |
| `construirPlan` / `asignarMedidasZona` / `motivoNoMitigable` / `verificarConsistencia` / `derivarRRef` | `buildPlan` / `assignZoneMeasures` / `nonMitigableReason` / `checkConsistency` / `deriveRRef` |
| `PgRiesgoAdapter` | `PgRiskAdapter` |
| env `COSTOS_REFERENCIA_CSV` | `COST_REFERENCES_CSV` |
## 13. Añadidos de `claude-risk-integration` (2026-12-09, risk engine)

| Español (motor / SDD 09) | Inglés | Dónde |
|---|---|---|
| `puntajeSinRecorte` | `unclippedScore` (JSON) / `unclipped_score` (SQL) | `risk_result`, `PropertyDetail`, `PropertySimulationResult.unclippedScoreBefore/After` |
| R_bruto | `rawScore` / `raw_score` | `risk_result` |
| `puntajeReferencia` | `referenceScore` / `reference_score` | `risk_result`, `PropertyDetail` |
| `aportes[].componente` | `contributions[].component` (`hazard`, `physicalVulnerability`, `socialVulnerability`, `exposure`) | `risk_result`, `PropertyDetail` |
| calibración (`rRef`, `eRef`, `maxEventosZona`) | tabla `risk_calibration` (`r_ref`, `e_ref`, `max_zone_events`, `property_count`, `profile`, `calibration`) | `002_risk.sql` |
| `revision` del perfil | `revision` | `risk_result`, `risk_calibration`, `PropertyDetail` |
| `calculado_en` | `computed_at` | `risk_result`, `risk_calibration` |
| términos derivados del motor | `zoneEventHistory` (historial_zona), `noSewerage` (sin_alcantarillado), `noRetainingWall` (sin_muro_contencion), `noMitigationWorks` (sin_obra), `vulnerablePeopleShare` (poblacion_vulnerable), `sisbenGroup` (grupo_sisben), `tenure` (tenencia) | `contributions[].variable`; el resto usa los nombres JSON de §8.1 (`hazardLevel`, `watercourseDistanceM`, `slopePct`, `vegetationDistanceM`, `mainMaterial`, `structuralCondition`, `occupancyType`, `previousEvents`, `people`) |

### Comparación de intervención por zona

- `interventionComparison`, `InterventionScenario`: escenarios de mitigación y reubicación sobre los inmuebles inicialmente críticos.
- `criticalProperties`, `propertiesTreated`, `peopleProtected`: críticos de referencia, inmuebles tratados y personas que salen del nivel crítico.
- `childrenUnder5`, `olderAdults`, `peopleWithDisability`: contribuciones separadas a la vulnerabilidad social.

## Paquete de entrega
- `scripts/demo.sh`: arranque local de la demo con Compose.
- `compose.demo.yaml`: configuración adicional para el entorno de evaluación local.
- `DEMO_SAMPLE_DIR`: ubicación de los tres archivos de entrada dentro del contenedor.
- `data/official-sample/`: copia de evaluación. Respeta los nombres de archivos de entrada del reto.
- `deliverables/`: CSV del riesgo y del plan, documento de integración y guía de uso.
