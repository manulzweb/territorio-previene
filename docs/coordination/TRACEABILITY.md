# TRACEABILITY · Reto oficial → SDD → código → evidencia (PrevIA)

Dueño: `claude-product-review` (solo lectura del código). Fecha: 2026-12-09. Tarea `PR-01` de `EXECUTION-BOARD.md`.

**Fuentes y precedencia.** (1) Texto oficial del reto v3 (extraído del .docx; secciones citadas como §Reto, §Alcance, §Mínimos, §Entregables, §Criterios, §Privacidad, §Datos). (2) `DECISIONS.md`, `docs/sdd/24-reto-oficial-y-sample.md`, `AGENTS.md`. (3) `docs/contracts/openapi.yaml` **v1.0.0 (inglés, en migración por `claude-contract`)**, `docs/coordination/NAMING.md`. (4) SDD, `BACKLOG.md`, `docs/sdd/CHECKLIST.md`, logs de `docs/coordination/`. (5) Código de la carpeta de trabajo (`api/src`, `api/pipeline`, `api/sql`, `web/src`) y de la rama `origin/claude/project-thread-9bz05l` (en adelante **[rama]**: `api/src/risk/*` y `web/` más nuevo, commit `fd82834`). (6) Auditorías previas `AUDITORIA-RISK-ENGINE.md` y `AUDITORIA-FRONTEND.md`.

**Estados.** `NOT_STARTED` · `SIMULATED` (solo MSW/fixture) · `IMPLEMENTED` (existe código) · `INTEGRATED` (funciona con sus dependencias reales) · `VERIFIED` (evidencia reproducible: prueba que pasa o corrida registrada por un tercero). Un documento no es evidencia de implementación.

**Limitación de esta revisión.** El host no tiene Node (`node`/`npx` no existen) ni `pytest`: **no pude reejecutar** ninguna prueba. Las pruebas que cito como VERIFIED fueron reproducidas por un tercero (auditorías); las demás figuran como "declaradas" (log del autor) y no suben el estado por sí solas.

## 0. Hechos estructurales que condicionan toda la matriz

| # | Hecho | Evidencia |
|---|---|---|
| H1 | **No hay Risk Engine en la carpeta de trabajo.** `api/src/risk/` existe solo en [rama]; `AppModule` no registra ningún módulo de riesgo; no existe `api/sql/002_*` (tabla `resultado_riesgo`). | `api/src/app.module.ts:19-21`; `ls api/sql` = `001_ediciones.sql`, `003_bonos.sql`; `git ls-tree` [rama] |
| H2 | Por H1, **todo el backend del plan responde 503** con datos reales: el adaptador lee `resultado_riesgo` y lanza `RiesgoNoDisponibleError`. Arrastra a `/plan`, `/plan/resumen`, `/plan.csv`, `/plan/:idZona`, `/simulaciones` e `/indicadores`. | `api/src/plan/pg-riesgo.adapter.ts:69-78`; `api/src/alertas/indicadores.controller.ts:41-42` |
| H3 | **No existe API de lectura** (T08): sin `/inmuebles`, `/inmuebles/{id}`, `/inmuebles/{id}/simulacion`, `/zonas`, `/resultados.csv`, `/publico/agregados`, `/capas/*`, `/visitas`, `/config`. El frontend depende de todas. | `grep @Controller api/src` (solo health, me, ingestas, plan, alertas, indicadores, notificaciones, familia) |
| H4 | **Frontend 100 % sobre MSW.** El `web/` de la carpeta es el anterior (`2f7aaaa`, sin comunicaciones ni ficha); el nuevo está solo en [rama]. Ninguna pantalla se ha ejecutado contra la API Nest. | `web/src/main.tsx:10-13` (`VITE_USE_MOCKS`); `EXECUTION-BOARD.md` «Integración frontend ↔ API: NOT_STARTED» |
| H5 | **Deriva de contrato a tres bandas:** el frontend [rama] está tipado contra openapi **0.4.0 (español)**; el contrato actual es **1.0.0 (inglés)** (`/indicators`, `/alerts`, `/family/profile`, `/notifications`, `/properties`, `zoneId`, `propertyCount`…); el backend sigue en español (`/api/indicadores`, `/api/alertas`, `/api/familia/ficha`, `/api/notificaciones`, `/api/ingestas`). Hoy ninguna de las tres partes coincide con las otras dos. | `docs/contracts/openapi.yaml:1-20, 702-1099`; `NAMING.md`; controladores citados en §D |
| H6 | Perfil de riesgo de [rama] (482/283/90/55) ≠ SDD 09 / plan (409/314/121/66). El plan valida consistencia de perfil y responde 409 si no coincide. | `AUDITORIA-RISK-ENGINE.md` §3, F-05; `docs/coordination/claude-plan.md` (errores 409 `PERFIL_RIESGO_INCONSISTENTE`) |

---

## A. Matriz de requisitos oficiales

Abreviaturas de dueño (de `BOARD.md`/`EXECUTION-BOARD.md`): `cb`=claude-backend, `cr`=codex-risk, `cp`=claude-plan, `cab`=codex-api-bonus, `fe`=frontend, `cc`=claude-contract, `—`=sin dueño.

### A.1 Alcance obligatorio (§Alcance, §Mínimos)

| ID | Texto oficial (paráfrasis) | SDD/RF | Tarea | Dueño | Backend | Frontend | Pruebas | Estado | Brecha |
|---|---|---|---|---|---|---|---|---|---|
| OB-01 | Cargar y limpiar el sample: duplicados, coordenadas invertidas, vacíos, barrios inconsistentes (§Mínimos 1) | RF-01, D-019, D-020 | T02, T03 | cb | `api/pipeline/src/territorio/pipeline/clean.py:53-168` (pasos 1-6, `SIN_DATO`, `coordenada_corregida`, `construccion_nueva_sin_visita`); `POST /api/ingestas` `api/src/ingestas/ingestas.controller.ts:13` | `web/src/features/admin/AdminDashboard.tsx` (embudo; MSW `admin_kpis.json`) | `api/pipeline/tests/test_pipeline.py` (3 pruebas, declaradas); **915→910 reproducido por la auditoría de riesgo** | **VERIFIED** (pipeline) · ingesta IMPLEMENTED (smoke declarado) · UI SIMULATED | Pantalla admin no conectada al backend; el planificador no ve la calidad del dato. |
| OB-02 | Mapa interactivo con zonas (polígonos y cauces) e inmuebles coloreados por nivel (§Mínimos 2) | RF-02 | T08, T09 | fe, — | **No existe** `GET /zonas` ni `GET /inmuebles` (H3) | `web/src/map/layers/NativeLayers.tsx`, `web/src/map/layers/deckLayers.ts:28-47` | e2e Playwright 5/5 sobre MSW (auditoría frontend) | **SIMULATED** | Falta T08 (endpoints GeoJSON). |
| OB-03 | Modelo que combine amenaza, VF y VS, puntaje 0-100 y nivel (§Mínimos 3) | RF-03, D-016 | T04, T05 | cr | [rama] `api/src/risk/risk-engine.ts:36-90` (`components`, `raw`, `calibrate`, `classify`, `rank`) | `InmuebleDrawer.tsx:12-17` (A, VF, VS, E) | [rama] `api/test/risk/risk-regression.cjs`; auditoría: 22 pasan, 8 `todo` (F-01…F-08) | **VERIFIED en [rama], NOT_INTEGRATED** (no está en la carpeta, sin persistencia, sin endpoint) | H1, H6. F-01 (empates a 100 rompen el ranking), F-03 (rechaza `"Sin dato"` del pipeline). |
| OB-04 | Lista priorizada con filtros por localidad, barrio, zona y tipo de amenaza (§Mínimos 4) | RF-04 | T08, T10 | fe, — | **No existe** `GET /inmuebles` | [rama] `FilterBar.tsx`, `PriorityTable.tsx:20-60` | flows.test.tsx (MSW) | **SIMULATED** | T08. La tabla no muestra personas ni vulnerables. |
| OB-05 | Explicación por inmueble: qué variables subieron el puntaje (§Mínimos 5) | RF-05 | T04, T10 | cr, fe | `aportes` en [rama] `risk-engine.ts` (reparto de VF y VS) | [rama] `InmuebleDrawer.tsx:131` (top-5 aportes) | auditoría (aportes recomponen el puntaje, 1e-8) | **SIMULATED** (UI) · motor VERIFIED sin endpoint | F-04: la explicación omite A y E, que más pesan. Sin `GET /inmuebles/{id}`. |
| OB-06 | Plan por zona: medida (mitigar/reubicar/vigilar-controlar/comunicar), inmuebles y personas cubiertos, orden y regla que justifica (§Mínimos 6) | RF-06, D-023 | T06, T07 | cp | `api/src/plan/reglas.ts` (R1-R4), `plan.engine.ts`, `GET /api/plan` `plan.controller.ts:18-21`, `GET /api/plan/:idZona` `:44-47` (medida por inmueble), `GET /api/plan.csv` `:31-41` | [rama] `web/src/features/plan/PlanPage.tsx:44-100`, `ZonaInmuebles.tsx:11` | `api/test/plan/plan.test.ts` (33) + `plan.service.test.ts` (6), **declaradas**, contra puerto falso (`fabrica.ts`) | **IMPLEMENTED** (motor) · real 503 (H2) · UI SIMULATED | Backend `PlanZona` no trae `nombre_zona` ni `tipo_amenaza` (`api/src/plan/tipos.ts:172-191`) que la UI pinta; la UI no usa `/plan/:idZona` (medida por inmueble invisible). |
| OB-07 | Indicadores: inmuebles y personas por nivel; menores de 5, adultos mayores y discapacidad en crítico (§Mínimos 7) | RF-07 | T06, T11 | cab, cp | `api/src/alertas/indicadores.controller.ts:12-34` (deriva del plan) | [rama] `IndicadoresPage.tsx:22-110` | sin prueba del controlador | **IMPLEMENTED** · real 503 (H2) · UI SIMULATED | Ruta drift: contrato 1.0 `/indicators`. |
| OB-08 | Meta de reducción: cuántos inmuebles críticos (y personas) bajarían de nivel (§Mínimos 7, §Entregables 3) | RF-07, D-023 | T06, T11 | cp, fe | `MetaReduccion` en `api/src/plan/tipos.ts:113-125`; `metaReduccion` en `indicadores.controller.ts:23-31`; `POST /api/simulaciones` `plan.controller.ts:51-56` | [rama] `IndicadoresPage.tsx:34-90`, `SimulacionPage.tsx:13-37` | plan.test.ts (meta, monotonía, sensibilidad) declaradas; humo 66→4 sobre el sample con un **oráculo Python desechable fuera del repo** | **IMPLEMENTED** · real 503 · UI SIMULATED | `SimulacionPage` espera `antes/despues/criticosQueBajan/supuestos[]` (0.4.0); backend devuelve `ResultadoPlan` (`planId, zonas, resumen, supuestos{}`): **rompería al integrarse**. |
| OB-09 | Fórmula explicable (`Riesgo = A × (w1·VF + w2·VS) × E`); justificación y rangos (§Mínimos, §Entregables 2) | D-016, SDD 09 | T04, T05 | cr | [rama] `risk-engine.ts:61` (`raw`), `risk-profile.ts` | — | auditoría (oráculo independiente 910/910) | **VERIFIED en [rama]** | Perfil distinto del SDD 09 (H6); decisión pendiente en `DECISIONS.md` «pesos y cortes». |
| OB-10 | Responder en pocos minutos «¿qué zonas primero, con qué medida y por qué?» y «¿cuántos críticos bajarían?» (§Reto) | 01, 21 | T13 | fe, cp | ver OB-06/OB-08 | Plan + Indicadores (2 pantallas) | — | **SIMULATED** | Ver §C y hallazgo D-08. |

### A.2 Entregables (§Entregables)

| ID | Entregable | Tarea | Dueño | Evidencia | Estado | Brecha |
|---|---|---|---|---|---|---|
| EN-1 | Prototipo funcional desplegado (URL) o local con instrucciones | T13, T16-dep | cb, fe | `docker-compose.yml`, `api/Dockerfile`, `web/Dockerfile`, `README.md` | **IMPLEMENTED, nunca ejecutado** (Docker «sin probar», `claude-backend.md`) | Sin recorrido de 8 pasos ejecutado (AGENTS.md §7). Sin URL. |
| EN-2 | Modelo: variables, pesos, rangos, justificación + archivo `id_inmueble, puntaje, nivel, posición` | T04, T05 | cr | [rama] `exportCsv` `risk-engine.ts:98`; contrato `/results.csv` (`openapi.yaml:864`) | **IMPLEMENTED en [rama]**, sin endpoint ni archivo generado (no hay ningún `resultados*.csv` en el repo) | F-01: posiciones 1-10 ordenadas por id, no por riesgo. F-08: formato. |
| EN-3 | Plan por zona (tabla/vista) + meta de reducción (críticos y personas) | T06, T07 | cp | `GET /api/plan.csv` `plan.controller.ts:31-41` (incluye `criticos_antes/despues`, `personas_que_bajan`, `regla`) | **IMPLEMENTED**, 503 sin T04 | CSV sin `nombre_zona`, `tipo_amenaza` ni vulnerables. |
| EN-4 | Documento de integración (≤3 págs.): catastro, SISBÉN, POT, emergencias, formatos, actualización, notificaciones, datos personales | T14 | cb | `docs/sdd/25-documento-integracion.md` (533 palabras) | **IMPLEMENTED (borrador)** · CHECKLIST `[~]` | Revisar que cubra los 6 puntos y que las rutas citadas coincidan con v1.0.0. |
| EN-5 | Pitch 5 min con demo en vivo | T13 | — | `docs/sdd/21-pitch-strategy.md` | **NOT_STARTED** (guion sin demo ensayada) | Depende de EN-1 real. |

### A.3 Bonus (§Alcance «Opcional», §Criterios «Bonus»)

| ID | Bonus | SDD | Tarea | Dueño | Backend | Frontend | Pruebas | Estado | Brecha |
|---|---|---|---|---|---|---|---|---|---|
| BO-1 | Notificaciones a familias / alertas por zona, reales con números de prueba o simuladas | EST-01, D-021, D-025 | T16 | cab | `api/src/notificaciones/notificaciones.controller.ts:9-28`, `notificaciones.service.ts:40` (filtro `acepta_notificaciones`), `:116` (`enviada_simulada`), auditoría `:100-101` | [rama] `features/comunicaciones/NotificationWizard.tsx` (vista previa, aprobación, rótulo simulado) | `api/test/bonos/bonos.test.ts` (4: proveedor simulado, Twilio solo lista de prueba) declaradas; `bonos.e2e.cjs` | **IMPLEMENTED** (back y front por separado) | Rutas drift (`/api/notificaciones` vs `/notifications`); front 0.4.0. Requiere `zona_elemento` publicado. |
| BO-2 | Ficha imprimible para la familia | T18 | T18 | cab, fe | `api/src/familia/familia.controller.ts:10-28` (`no-store`) | [rama] `features/familia/FamiliaPage.tsx:20-76` (`window.print`) | — | **IMPLEMENTED** · front SIMULATED | **Deriva de método:** front `PUT /familia/consentimiento` (`FamiliaPage.tsx:21`), backend `POST` (`familia.controller.ts:16`). Depende de riesgo (H1) para el nivel. Registro por invitación no conectado (BOARD, petición abierta). |
| BO-3 | Alerta cuando la lluvia supere el umbral de una zona | T17 | T17 | cab | `api/src/alertas/alertas.controller.ts:15-33` + `lluvia.ts` (CSV de `api/data/`) | [rama] `ComunicacionesPage.tsx` (`useAlertas`) | `bonos.test.ts` «Alertas por zona» (declarada) | **IMPLEMENTED**, candidato más cercano a INTEGRATED (no depende de T04) | Ruta drift `/alerts`; no se ha visto funcionar contra la API. |
| BO-4 | Costeo del plan y comparación mitigar vs. reubicar | T19 | T19 | cp | `api/src/plan/costos.ts`, `CostoZona` `tipos.ts:150-156`, meta desglosada `…PorMitigacion/…PorReubicacion` | **Ninguna** vista (ni costo ni comparación) | plan.test.ts (costeo) declaradas | **IMPLEMENTED (backend parcial)** | Obras por metro/ha quedan `null`; sin pantalla comparativa. |
| BO-5 | Registro de visitas de campo desde el celular | — | — | — | **No existe** `POST/GET /visitas` | `features/campo/VisitasPage.tsx` solo lista (MSW) | — | **NOT_STARTED** (registro) | Bajo retorno; no priorizar. |
| BO-6 | Detección de construcciones nuevas | D-019 | T20 | cb, fe | bandera `construccion_nueva_sin_visita` `clean.py:134-141` | capa `NewConstructionLayer` (MSW) | pipeline (41 marcadas, reproducido) | **VERIFIED (dato)** · UI SIMULATED | Sin lista/endpoint. |
| BO-7 | Interfaz estética y fácil de entender | T15 | T15 | fe | — | design system, tokens, `contrast.test.ts` | lint/typecheck/test/e2e verdes (auditoría frontend) | **IMPLEMENTED** (MSW) | Ver §D. |

### A.4 Privacidad y reglas de datos (§Privacidad, §Datos, §Fuera de alcance)

| ID | Regla oficial | SDD | Evidencia | Estado | Brecha |
|---|---|---|---|---|---|
| PR-1 | Vistas públicas solo agregadas por zona o barrio, nunca hogares | D-024, SEG | Contrato `PublicAggregates` sin ids (`openapi.yaml:~560-587`); [rama] `PublicoPage.tsx:15,26`; motor `aggregateZones` [rama] con supresión <5 | **SIMULATED** (no hay endpoint público, H3) | F-07: regla «nivel máximo» → 12/14 zonas «crítico» (alarmista). Solo `zona`, sin selector `barrio`. |
| PR-2 | Al menos dos roles (funcionario y consulta pública) con accesos distintos | D-029, RF-08 | `api/src/auth/roles.ts`; `@Roles` en todos los controladores; `@AllowAnonymous` en health | **IMPLEMENTED** · smoke-rbac declarado (CHECKLIST `[x]` T00) | Migración de roles a inglés (`planner`, `field`…) pendiente y rompe la UI y `user.role` a la vez. `campo` ve el plan de todas las zonas (TODO `plan.controller.ts:11`). |
| PR-3 | Mensajes dirigidos a un hogar solo con `acepta_notificaciones = True`; alertas por zona sin restricción | D-021 | `notificaciones.service.ts:40` (`FILTER (WHERE h.acepta_notificaciones IS TRUE …)`); UI muestra «elegibles de total» `NotificationWizard.tsx:175-189` | **IMPLEMENTED** (prueba de filtro SQL no identificada) | Añadir prueba explícita del filtro contra BD. |
| PR-4 | No usar teléfonos reales; pruebas con números de prueba o simuladas | D-025 | `notification-provider.ts` (Simulation por defecto; Twilio solo lista de prueba, `bonos.test.ts`) | **IMPLEMENTED** | — |
| PR-5 | Acuse simulado identificado como tal | AGENTS §5, D-013 | `procedencia: simulacion_notificacion`, estado `enviada_simulada`; rótulo en UI `NotificationWizard.tsx:96,208` | **IMPLEMENTED** | — |
| PR-6 | Separar datos de hogares y limitar por rol (§Criterios Privacidad) | D-029, D-030 | `hogar` separado (`001_ediciones.sql`); `familia` solo su ficha, `no-store` | **IMPLEMENTED** | Ficha de familia por cabecera `x-invitacion-familia`: revisar fuga por token (security). |
| PR-7 | Solo sample o datos abiertos citados | D-027 | sin datos externos | **IMPLEMENTED** | — |

---

## B. Rúbrica del jurado (estimación honesta hoy, escala 0–5)

| Criterio (peso) | Evidencia que existe | Evidencia que falta | Est. | Justificación |
|---|---|---|---|---|
| Impacto y población vulnerable (25 %) | Índice de prioridad ponderado por vulnerables y meta con vulnerables en crítico antes/después en el motor del plan (`tipos.ts:113-125`); pantalla Indicadores con meta (MSW). | Cifras reales (solo humo con oráculo externo, 66→4); vulnerables por zona en el plan; priorización que muestre vulnerables por inmueble. | **2,5** | El diseño es bueno, pero hoy ninguna cifra sale de la cadena real y la meta en la demo sería de fixtures. |
| Uso de datos y calidad técnica (25 %) | Pipeline 915→910 reproducido; motor de riesgo con oráculo independiente y propiedades (22 pruebas); tipado estricto y CI web. | Motor en la carpeta y persistido; F-01 (ranking), F-03 (`Sin dato`), F-04 (explicación sin A/E); perfil único; `resultados.csv`. | **3** | Lo mejor del proyecto, pero el núcleo no está integrado y el ranking top-10 sale mal ordenado. |
| Calidad del plan (15 %) | Reglas R1-R4 citadas, orden por IP, sensibilidad ±20 %, supuestos declarados, CSV. | Nombre y amenaza de zona en la respuesta, medida por inmueble en UI, supuestos visibles, vulnerables por zona, datos reales. | **2,5** | Motor sólido (si sus 39 pruebas pasan), presentación incompleta e inexistente con datos reales. |
| Viabilidad (15 %) | Stack libre, `26-viabilidad.md`, compose y Dockerfiles. | Un despliegue ejecutado alguna vez; costos de operación; tiles OSM no aptos para producción; README de ejecución probado. | **2** | Nunca se ha levantado el sistema completo. |
| Interoperabilidad (10 %) | OpenAPI 1.0.0 validado (redocly), GeoJSON, CSV, doc 25. | Que backend y frontend implementen ese contrato; endpoints GeoJSON reales. | **3** | Contrato bien hecho; código lo incumple hoy (H5). |
| Privacidad (10 %) | RBAC 5 roles, filtro `acepta_notificaciones`, envío simulado rotulado y auditado, `no-store`, soft delete. | Endpoint público agregado; prueba del filtro; agregación pública no alarmista. | **3** | Bases correctas; falta la pieza visible (vista pública real). |
| Bonus (+5) | Alertas por lluvia, notificaciones simuladas con aprobación y ficha familiar, cada una con back y front, pero sin unir. | Uno funcionando de punta a punta en la demo. | **+1,5** | El reto pide «al menos un bonus funcionando en la demo»; hoy ninguno lo está. |

**Total estimado hoy ≈ 53/100 + 1,5 bonus** (= (2,5·25 + 3·25 + 2,5·15 + 2·15 + 3·10 + 3·10)/5). Si la demo se hace sobre MSW sin decirlo, el riesgo es que el jurado lo detecte en preguntas y castigue Calidad técnica y Viabilidad. Con H1–H5 cerrados, el techo realista es ~75-80.

---

## C. Las 10 preguntas que PrevIA debe responder

Ruta = pantalla → endpoint → motor. «Real» exige que los tres existan y estén conectados.

| # | Pregunta | Pantalla [rama] | Endpoint que usa la UI | Backend real | Motor | Cadena hoy |
|---|---|---|---|---|---|---|
| Q1 | ¿Qué zonas atiendo primero? | `/planificador/plan` `PlanPage.tsx` (col. Orden) | `GET /plan` | `GET /api/plan` existe (503 sin T04) | `plan.engine.ts` (IP) | **MOCK** |
| Q2 | ¿Qué inmuebles tienen mayor riesgo? | `/planificador/territorio` `PriorityTable.tsx` | `GET /inmuebles` | **no existe** | [rama] `rank` (F-01) | **MOCK** |
| Q3 | ¿Por qué? | `InmuebleDrawer.tsx:12-17,131` | `GET /inmuebles/{id}` | **no existe** | [rama] `aportes` (sin A/E) | **MOCK** |
| Q4 | ¿Quién está expuesto? | Drawer (personas); Plan (personas por zona) | `/inmuebles/{id}`, `/plan` | parcial (`/api/plan`) | E del motor | **MOCK** |
| Q5 | ¿Qué población vulnerable? | `IndicadoresPage.tsx:95-110` (global) | `GET /indicadores` | existe (503); v1.0 lo llama `/indicators` | plan → meta | **MOCK**; por zona: **no hay respuesta** |
| Q6 | ¿Qué medida por inmueble o grupo? | Plan (medida de zona); `ZonaInmuebles.tsx` no muestra medida | `/plan`, `/inmuebles?zona=` | `GET /api/plan/:idZona` trae medida por inmueble, **la UI no lo llama** | `reglas.ts` | **MOCK** (zona) / **sin UI** (inmueble) |
| Q7 | ¿Por qué esa medida? | Plan, fila expandida «Regla» | `/plan` | `regla` + `reglas[]` | `reglas.ts` R1-R4 | **MOCK** |
| Q8 | ¿Cuántos críticos bajarían de nivel? | Indicadores (meta) y Simulación | `/indicadores`, `POST /simulaciones` | existen (503); `/simulaciones` con **forma distinta** a la que espera la UI | `simulacion.ts` | **MOCK** (y rompería al integrar) |
| Q9 | ¿Cuántas personas se benefician? | Indicadores/Simulación `personasQueBajan` | idem | idem | idem | **MOCK** |
| Q10 | ¿Cómo cambia el riesgo bajo escenarios? | Simulación (solo elegir zonas) | `POST /simulaciones {zonas}` | acepta `coeficientes` y calcula sensibilidad ±20 % | `plan.engine.ts` | **MOCK**; UI no permite editar coeficientes ni muestra la sensibilidad |

**Cobertura:** 10/10 tienen pantalla; **0/10 tienen cadena real**. Q5 por zona y Q6 por inmueble no tienen respuesta en la UI ni con mocks.

---

## D. Hallazgos de producto y UX

| ID | Sev. | Hallazgo | Ubicación | Acción sugerida | Dueño |
|---|---|---|---|---|---|
| D-01 | **BLOCKER** | El Risk Engine no está en la carpeta ni persistido; todo el plan/indicadores da 503. | `api/src/app.module.ts:19-21`; `pg-riesgo.adapter.ts:78`; falta `api/sql/002_*` | Traer `api/src/risk` de [rama] (con autorización de Susie), crear `RiskModule` + `resultado_riesgo` + hook de publicación. | codex-risk |
| D-02 | **BLOCKER** | Sin API de lectura: mapa, lista, ficha, público y `results.csv` no tienen backend. | ausencia en `api/src/*` (H3); contrato `openapi.yaml:823-881, 963` | Implementar T08 directamente en inglés según v1.0.0. | claude-backend (asignar) |
| D-03 | **BLOCKER** | Deriva de contrato a tres bandas (front 0.4.0 español, contrato 1.0.0 inglés, backend español). | `NAMING.md`; p. ej. `indicadores.controller.ts:36` vs `openapi.yaml:954` | Congelar v1.0.0; regenerar `schema.d.ts` en web; migrar controladores en un solo corte; prueba de contrato (p. ej. comparar rutas de Nest con `paths`). | claude-contract (coordina), cada dueño migra |
| D-04 | CRITICAL | `POST /simulaciones`: UI espera `antes/despues/criticosQueBajan/supuestos[]`; backend devuelve `ResultadoPlan` con `etiqueta: simulacion_hipotetica`. | [rama] `SimulacionPage.tsx:13-37`; `plan.controller.ts:51-56` | Reescribir la pantalla contra `PlanSimulationResult` v1.0.0 (`summary.target`, `levelCountsBefore/After`). | frontend |
| D-05 | CRITICAL | `PlanZona` del backend sin `nombre_zona`/`tipo_amenaza`: la columna Zona y Amenaza saldrían vacías («—»). | `api/src/plan/tipos.ts:172-191`; [rama] `PlanPage.tsx:52-57` | Añadir `zoneName`, `hazardType` desde `zona_elemento`. | claude-plan |
| D-06 | CRITICAL | F-01: los 10 primeros del ranking quedan empatados en 100 y ordenados por id (el de mayor riesgo real sale 6.º). Afecta EN-2 «posición» y Q2. | [rama] `risk-engine.ts:81-90` | Ordenar por raw sin recortar; recortar solo para mostrar. Igual para el what-if (F-02). | codex-risk |
| D-07 | HIGH | Explicación sin A ni E (F-04): el jurado pregunta «qué subió el puntaje» y no aparecen amenaza ni personas. | [rama] `risk-engine.ts` (`aportes`); `InmuebleDrawer.tsx:131` | Aportes de los 4 componentes (marginal o Shapley) y frase en lenguaje llano en el drawer. | codex-risk + frontend |
| D-08 | HIGH | La meta de reducción y los vulnerables no están en la primera pantalla: el planificador aterriza en Territorio; la meta está en Indicadores **debajo del gráfico** o en Simulación tras pulsar «Simular». | [rama] `shells.tsx:81-84`; `IndicadoresPage.tsx:30-36` | Banda fija de 4 cifras (críticos antes→después, personas que bajan, menores 5/mayores/discapacidad en crítico antes→después) en la cabecera de Plan y Territorio. | frontend |
| D-09 | HIGH | Plan por zona incompleto frente al reto: no muestra vulnerables por zona (el backend los calcula en `meta`), ni supuestos, ni medida por inmueble (`/plan/:idZona` no se usa), ni costo. | [rama] `PlanPage.tsx:79-100`, `ZonaInmuebles.tsx:11` | Fila expandida: vulnerables antes/después, supuestos (A×0,6, VF×0,5), tabla del detalle de `/plan/{zoneId}` con medida, regla y nivel antes→después. | frontend |
| D-10 | HIGH | Ficha familiar: `PUT` en UI vs `POST` en backend; el consentimiento fallaría (405). | [rama] `FamiliaPage.tsx:21`; `familia.controller.ts:16` | Usar `POST /family/consent` (v1.0.0). | frontend |
| D-11 | HIGH | Perfil de riesgo sin decidir (SDD 09 vs [rama]); el plan devuelve 409 si no coincide. | `AUDITORIA-RISK-ENGINE.md` §6; `DECISIONS.md` «pendientes» | Decisión de Susie y registro en `DECISIONS.md`; un solo `perfilEdicion` compartido. | codex-risk + claude-plan (decide Susie) |
| D-12 | HIGH | Ningún bonus funciona de punta a punta. El más barato: alerta por lluvia (no depende de T04). | `alertas.controller.ts:15`; [rama] `comunicaciones/queries.ts:3` | Migrar a `/alerts`, probar contra API real y ensayarlo en la demo. | codex-api-bonus + frontend |
| D-13 | MEDIUM | Vista pública: «nivel máximo» marca 12/14 zonas críticas (F-07), poco informativo y alarmista; solo nivel `zona`. | [rama] `risk-engine.ts:103` (`aggregateZones`); `PublicoPage.tsx:15` | Distribución por nivel con supresión <5 y % de inmuebles altos+críticos; selector zona/barrio. | codex-risk + frontend |
| D-14 | MEDIUM | La tabla priorizada no muestra personas ni vulnerables por inmueble (criterio de Impacto). | [rama] `PriorityTable.tsx:20-60` | Columnas «Personas» y «Vulnerables» (conteo, sin datos de hogar). | frontend (requiere campo en `/properties`) |
| D-15 | MEDIUM | Simulación no permite editar coeficientes ni muestra la sensibilidad ±20 % que el backend ya calcula (Q10). | [rama] `SimulacionPage.tsx:80-102` | Dos sliders (A, VF) y la tabla optimista/base/conservador. | frontend |
| D-16 | MEDIUM | Sin comparación mitigar vs. reubicar ni costo en UI, aunque el backend lo tiene a medias. | `api/src/plan/costos.ts`; sin pantalla | Tarjeta por zona: costo conocido, críticos que bajan por mitigación vs. reubicación. | frontend + claude-plan |
| D-17 | MEDIUM | `campo` lee el plan de todas las zonas (TODO). Minimización (Ley 1581). | `plan.controller.ts:11-12` | Filtrar por zona asignada o quitar `campo` de `/plan` hasta que exista la asignación. | claude-plan |
| D-18 | MEDIUM | Migración de roles a inglés rompe a la vez backend, guardas del front y `user.role`. | `NAMING.md` §2; `api/src/auth/roles.ts` | Hacerla en un solo corte con script SQL y prueba RBAC. | claude-backend |
| D-19 | LOW | Decorativo/sin valor: `InterventionScenarioLayer` definida y no usada; chunk de gráficas 1,47 MB para un gráfico de barras; capa de eventos históricos sin pregunta que la use. | [rama] `deckLayers.ts:108`; `LevelsChart.tsx` | Quitar o usar la capa para el «después» del plan; reemplazar gráfico por barras antd/CSS. | frontend |
| D-20 | LOW | CSV de resultados con 15 decimales y números entre comillas (F-08). | [rama] `risk-engine.ts:98` | Redondear a 2 decimales, sin comillas. | codex-risk |
| D-21 | SUGGESTION | Registro de visitas desde el celular: bonus de bajo peso; no invertir antes de cerrar D-01…D-12. | `VisitasPage.tsx` | Diferir. | — |
| D-22 | SUGGESTION | Añadir al README el recorrido de 8 pasos con capturas reales (no MSW) como evidencia para Viabilidad. | `README.md` | Tras D-01…D-04. | claude-backend |

---

## E. Top 10 brechas de la ruta crítica (por impacto en la rúbrica)

1. **D-01** Risk Engine en la carpeta, persistido y conectado (desbloquea Impacto 25 %, Datos 25 %, Plan 15 %).
2. **D-03** Un solo contrato (v1.0.0) implementado por backend y frontend; regenerar tipos.
3. **D-02** API de lectura T08 (`/properties`, `/properties/{id}`, `/zones`, `/results.csv`, `/public/aggregates`).
4. **D-06 / D-11** Ranking sin empates a 100 y perfil de riesgo decidido (entregable 2 y credibilidad del modelo).
5. **D-04** Simulación alineada al backend (meta de reducción y escenarios, Q8-Q10).
6. **D-08** Meta y vulnerables en la primera pantalla del planificador (Impacto 25 %).
7. **D-09 / D-05** Plan por zona completo: nombre, amenaza, vulnerables, supuestos y medida por inmueble (Plan 15 %).
8. **D-07** Explicación con los 4 componentes (Datos 25 %).
9. **EN-1** Levantar compose una vez y ejecutar el recorrido de 8 pasos contra la API real (Viabilidad 15 %).
10. **D-12** Un bonus de punta a punta (alerta por lluvia), con **D-10** y **D-13** si queda tiempo.
