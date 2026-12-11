# CHECKLIST de progreso

Actualizado: 2026-12-10. Leyenda: `[x]` hecho y verificado · `[~]` en curso o hecho a medias · `[ ]` pendiente · `[-]` descartado.
**Regla (BOARD.md):** cada agente marca su casilla al terminar, con enlace a lo creado o a la prueba que lo demuestra. «Verificado» = probado ejecutándolo, no solo escrito.
**Verificación de esta revisión (2026-12-10, sin Docker ni PostgreSQL):** API `tsc` sin errores y 245 pruebas pasan (7 omitidas, requieren PostgreSQL/Redis); web 44 pruebas y compilación; pipeline 5 pruebas con el sample oficial. Las cifras del plan salen de ejecutar los motores sobre el sample limpio. Lo que exige Docker, PostgreSQL o navegador real queda marcado `[~]` o `[ ]`.

## 1. Entregables oficiales del reto
- [~] **1 Prototipo funcional** · API, web y 5 roles; arranque para el jurado con `./scripts/demo.sh` ([README](../../README.md)) y flujo de CI `delivery-ci`; falta confirmar que `demo.sh` y ese flujo pasan en una máquina con Docker
- [x] **2 Modelo de riesgo y CSV** · [OFICIAL-1 `1.4.0-matrix-cuts`](09-risk-engine.md) con justificación de pesos y cortes, y [`risk-results.csv`](../../deliverables/risk-results.csv) (910 filas: 189 bajo, 388 medio, 244 alto, 89 crítico) (T04/T05).
- [x] **3 Plan por zona y meta** · [`prevention-plan.csv`](../../deliverables/prevention-plan.csv): 14 zonas; **89 críticos = 54 se mitigan + 35 se reubican**; proyección 89 → 0 críticos y 539 personas que salen de crítico (T06/T07).
- [x] **4 Documento de integración** · [PDF de dos páginas](../../deliverables/integration.pdf), generado desde [`25`](25-documento-integracion.md) con `scripts/build-integration-pdf.py` (falla si pasa de 3 páginas) (T14).
- [~] **5 Pitch 5 + 5 min con demo** · guion en [`21-pitch-strategy.md`](21-pitch-strategy.md); falta ensayo y fijar el guion con las cifras de esta revisión (T13)

## 2. Alcance obligatorio (RF-01 a RF-08)
- [x] RF-01 Cargar y limpiar el sample · verificado: 915→910 (5 duplicados, 3 coordenadas, 6 barrios, 37 vacíos, 41 construcciones 2026) · [`api/pipeline/`](../../api/pipeline/), [`api/src/ingestions/`](../../api/src/ingestions/)
- [x] RF-02 Mapa con zonas, cauces e inmuebles por nivel (T09) · frontend · verificado con la API real y E2E · [`web/src/features/territory/`](../../web/src/features/territory/)
- [x] RF-03 Puntaje 0–100 y nivel explicable (T04) · [`risk-engine.ts`](../../api/src/risk/risk-engine.ts); aportes por variable que reconstruyen el puntaje (prueba de regresión sobre los 910 inmuebles)
- [x] RF-04 Lista priorizada con filtros (T10, T08) · 910 inmuebles, 89 críticos · [`PriorityList.tsx`](../../web/src/features/territory/PriorityList.tsx)
- [x] RF-05 Explicación por inmueble (T04, T10) · ficha con componentes, aportes y variables · [`PropertyPanel.tsx`](../../web/src/features/territory/PropertyPanel.tsx)
- [x] RF-06 Plan por zona: medida, orden, regla, cobertura (T06/T07) · [`plan.engine.ts`](../../api/src/plan/plan.engine.ts); pruebas `api/test/plan/` sobre el sample
- [x] RF-07 Indicadores y meta de reducción (T06/T11) · meta «89 críticos: 54 mitigan, 35 reubican»; vulnerables en crítico (menores de 5: 119 → 0, adultos mayores: 64 → 0, discapacidad: 13 → 0) · [`ReductionTarget.tsx`](../../web/src/features/plan/ReductionTarget.tsx)
- [x] RF-08 Privacidad y roles · RBAC con 5 roles; vista pública anónima con celdas de menos de 5 inmuebles agrupadas y cifras redondeadas (27 pruebas de agregación) · [`public-aggregates.ts`](../../api/src/territory/public-aggregates.ts), [`roles.ts`](../../api/src/auth/roles.ts)
- [x] RF-09 Admin valida data + dashboard KPIs · backend y vista React ([`web/src/features/admin/`](../../web/src/features/admin/)); el flujo completo con PostgreSQL no se ejecutó en esta revisión

## 3. Tareas del backlog ([`BACKLOG.md`](../../BACKLOG.md))
### P0
- [x] T00 NestJS + Better Auth + RBAC + Postgres + Compose · claude-backend · verificado con `api/scripts/smoke-rbac.sh` (Docker sin probar)
- [x] T01 Contratos preliminares · [`openapi.yaml`](../contracts/openapi.yaml) (se ajusta con cada tarea)
- [x] T02 Data Quality Pipeline · claude-backend · 3 pruebas pasan (`TP_SAMPLE_DIR=… pytest`)
- [x] T03 Ingesta del admin (backend) · claude-backend · verificado con `api/scripts/smoke-ingestas.sh` y a mano (publicar, restaurar, modo producción)
- [x] T04 Risk Engine OFICIAL-1 · [`api/src/risk/`](../../api/src/risk/) · revisión `1.4.0-matrix-cuts`
- [x] T05 Calibración + CSV de resultados · [`risk-results.csv`](../../deliverables/risk-results.csv); cortes justificados en [`09`](09-risk-engine.md) (D-032)
- [x] T06 Intervention Engine (plan por zona) · reglas R1–R4, orden por índice de prioridad y sensibilidad ±20 % que decide de nuevo las medidas · [`api/src/plan/`](../../api/src/plan/)
- [x] T06b Simulación what-if por inmueble · `POST /properties/{id}/simulation` (pruebas unitarias)
- [x] T07 Plan por zona exportable · `GET /plan.csv` y [`prevention-plan.csv`](../../deliverables/prevention-plan.csv) (incluye críticos mitigados y reubicados); reporte PDF por zona
- [~] T08 API de lectura (inmuebles, riesgo, zonas, plan, indicadores) · implementada y con pruebas unitarias; las pruebas contra PostgreSQL (`territory.pg.test.ts`) no se ejecutaron en esta revisión
- [x] T09 Mapa interactivo · frontend · MapLibre + deck.gl con datos reales · E2E `web/e2e/flows.spec.ts`
- [x] T10 Lista priorizada, filtros y ficha con simulador · frontend · what-if real (`POST /properties/{id}/simulation`)
- [x] T11 Panel de plan, simulación e indicadores · frontend · `POST /simulations`: 89 críticos → 0 (54 mitigan, 35 reubican) · [`web/src/features/plan/`](../../web/src/features/plan/)
- [x] T12 Vista del Data Quality Pipeline en la UI · frontend · [`AdminPage.tsx`](../../web/src/features/admin/AdminPage.tsx)
- [x] T12b Validación de edición + dashboard del admin · carga, validación, publicación e historial en `web/src/features/admin/ingestions/` (flujo con PostgreSQL sin ejecutar aquí)
- [~] T13 QA E2E y guion del pitch · hay E2E con Playwright (`web/e2e/`) que no se ejecutó en esta revisión; falta ensayar el pitch
- [x] T14 Documento de integración, viabilidad y README de ejecución · [`25`](25-documento-integracion.md), [`26`](26-viabilidad.md) y la guía para el jurado del [README](../../README.md)
### P1
- [~] T15 Pulido de interfaz · sistema de diseño cívico y mapa 3D en `develop`; falta revisión final de accesibilidad
- [x] T16 Notificaciones · cola, plantillas, consentimiento por canal, simulación y proveedores reales (Twilio SMS/WhatsApp, correo, push); sin credenciales todo es simulado
- [x] T17 Alerta por lluvia · [`rain.ts`](../../api/src/alerts/rain.ts)
- [x] T18 Ficha familiar · [`FamilyPage.tsx`](../../web/src/features/family/FamilyPage.tsx) (imprimible)
- [x] T19 Costeo y comparación mitigar vs. reubicar · [`costs.ts`](../../api/src/plan/costs.ts), `interventionComparison` por zona
- [~] T20 Construcciones nuevas 2026 · la bandera y la regla R3 (visita técnica) existen; falta una lista dedicada en la interfaz
- [x] codex-api-bonus · T16/T17/T18 y meta de T11 · alta de familia por QR incluida en `develop` · [evidencia](../coordination/codex-api-bonus.md)
### P2
- [-] T21 Capa 2 con datos reales (eliminada, D-027) · [ ] T22 OR-Tools / IA

## 4. Flujos críticos de la demo
- [x] Admin sube el sample → ve embudo 915→910 y errores → publica → restaura una edición anterior (backend)
- [~] Planificador abre el mapa, ordena por prioridad y abre un inmueble con su explicación · cubierto por `web/e2e/flows.spec.ts` y pruebas de interfaz; E2E con navegador sin ejecutar en esta revisión
- [~] Simulación what-if de un inmueble (T06b) · API y pantalla con pruebas; sin E2E
- [x] Plan por zona + antes/después + población vulnerable en crítico · tarjeta «Críticos atendidos: 54 se mitigan · 35 se reubican» (prueba de interfaz)
- [x] Al menos un bonus funcionando · notificación simulada, alerta por lluvia, ficha familiar imprimible y costeo (pruebas `api/test/bonus/`)
- [x] Vista pública con agregados, sin hogares ni ids · `GET /api/public/aggregates` anónimo (pruebas de agregación)
- [ ] Arranque limpio con `./scripts/demo.sh` en otra máquina · el flujo `delivery-ci` lo verifica en cada PR a `develop`; confirmar que está en verde

## 5. Criterios del jurado (qué evidencia hay)
- [x] Impacto y poblaciones vulnerables (25 %) · 89 críticos (539 personas; 119 menores de 5, 64 adultos mayores y 13 con discapacidad) pasan a 0 en la proyección; el puntaje da más peso a la población vulnerable
- [x] Uso de datos y calidad técnica (25 %) · pipeline con los 5 errores del sample tratados (5 pruebas), modelo explicable con aportes por variable y justificación de pesos y cortes
- [x] Calidad del plan (15 %) · medida por zona con regla, orden por índice de prioridad, meta medible y sensibilidad ±20 % (supuestos declarados; validar en la mentoría 2)
- [~] Viabilidad (15 %) · [`26-viabilidad.md`](26-viabilidad.md)
- [~] Interoperabilidad (10 %) · OpenAPI + GeoJSON · [`openapi.yaml`](../contracts/openapi.yaml)
- [x] Privacidad (10 %) · 5 roles, vista pública agregada con supresión de celdas pequeñas, consentimiento por canal, auditoría y soft delete
- [x] Bonus (+5) · varios implementados (ver T16–T19)

## 6. Documentación (SDD)
- [x] Reto oficial resumido y cifras del sample verificadas · [`24`](24-reto-oficial-y-sample.md)
- [x] Decisiones D-016 a D-032 · [`DECISIONS.md`](../../DECISIONS.md)
- [x] Roles, vistas y RBAC · [`27`](27-roles-vistas-rbac.md)
- [x] ADR, diagramas y contratos alineados · [`docs/adr`](../adr/README.md), [`docs/diagrams`](../diagrams/README.md), [`docs/contracts`](../contracts/openapi.yaml)
- [~] UX/UI · [`28`](28-ux-ui-decisiones.md) en construcción (otro hilo)
- [~] Auditoría del SDD · contradicciones corregidas; `AUDITORIA-SDD.md` con la tabla original
- [ ] Matriz de trazabilidad actualizada con los IDs finales
- [x] Coordinación entre agentes · [`docs/coordination/`](../coordination/BOARD.md)

## 7. Pendientes que necesitan a Susie
- [ ] Probar `./scripts/demo.sh` con Docker (donde se revisó esto no hay Docker) y confirmar que `delivery-ci` pasa
- [ ] Revisar y fusionar el PR de cortes 25/50/75 y de la meta 54 + 35
- [ ] Credenciales de Twilio y número de prueba (solo para envíos reales; sin ellas todo es simulado)
- [ ] Validar los cortes 25/50/75 y los coeficientes de mitigación con el experto (mentorías 1 y 2)
- [ ] Información adicional sobre los roles (P-08 del documento 27)
