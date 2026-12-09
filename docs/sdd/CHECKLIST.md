# CHECKLIST de progreso

Actualizado: 2026-12-09. Leyenda: `[x]` hecho y verificado · `[~]` en curso o hecho a medias · `[ ]` pendiente · `[-]` descartado.
**Regla (BOARD.md):** cada agente marca su casilla al terminar, con enlace a lo creado o a la prueba que lo demuestra. «Verificado» = probado ejecutándolo, no solo escrito.

## 1. Entregables oficiales del reto
- [~] **1 Prototipo funcional** · claude-backend / frontend · API y frontend (Tailwind, datos reales, 5 roles) verificados juntos sin Docker; falta empaquetado probado en Docker · [`api/README.md`](../../api/README.md)
- [~] **2 Modelo de riesgo + `resultados_riesgo.csv`** · codex-risk · modelo especificado en [`09-risk-engine.md`](09-risk-engine.md); falta implementarlo y generar el CSV (T04/T05)
- [ ] **3 Plan de prevención por zona con meta (inmuebles y personas)** · por asignar · reglas en [`10-intervention-optimizer.md`](10-intervention-optimizer.md) (T06/T07)
- [~] **4 Documento de integración (≤ 3 págs.)** · claude-backend · borrador en [`25-documento-integracion.md`](25-documento-integracion.md); falta exportar y revisar (T14)
- [~] **5 Pitch 5 + 5 min con demo** · guion en [`21-pitch-strategy.md`](21-pitch-strategy.md); falta ensayo (T13)

## 2. Alcance obligatorio (RF-01 a RF-08)
- [x] RF-01 Cargar y limpiar el sample · verificado: 915→910 (5 duplicados, 3 coordenadas, 6 barrios, 37 vacíos, 41 construcciones 2026) · [`api/pipeline/`](../../api/pipeline/), [`api/src/ingestas/`](../../api/src/ingestas/)
- [x] RF-02 Mapa con zonas, cauces e inmuebles por nivel (T09) · frontend · verificado con la API real y E2E · [`web/src/features/territory/`](../../web/src/features/territory/)
- [ ] RF-03 Puntaje 0–100 y nivel explicable (T04) · codex-risk
- [x] RF-04 Lista priorizada con filtros (T10, T08) · frontend verificado: 910 → 66 críticos con filtro · [`PriorityList.tsx`](../../web/src/features/territory/PriorityList.tsx)
- [x] RF-05 Explicación por inmueble (T04, T10) · ficha con componentes, aportes y variables · [`PropertyPanel.tsx`](../../web/src/features/territory/PropertyPanel.tsx)
- [ ] RF-06 Plan por zona: medida, orden, regla, cobertura (T06/T07)
- [ ] RF-07 Indicadores y meta de reducción (T06/T11)
- [~] RF-08 Privacidad y roles · RBAC con 5 roles verificado; falta vista pública agregada · [`api/src/auth/roles.ts`](../../api/src/auth/roles.ts)
- [~] RF-09 Admin valida data + dashboard KPIs · backend verificado (publicar/rechazar/restaurar, KPIs básicos); falta vista React (T12b)

## 3. Tareas del backlog ([`BACKLOG.md`](../../BACKLOG.md))
### P0
- [x] T00 NestJS + Better Auth + RBAC + Postgres + Compose · claude-backend · verificado con `api/scripts/smoke-rbac.sh` (Docker sin probar)
- [x] T01 Contratos preliminares · [`openapi.yaml`](../contracts/openapi.yaml) (se ajusta con cada tarea)
- [x] T02 Data Quality Pipeline · claude-backend · 3 pruebas pasan (`TP_SAMPLE_DIR=… pytest`)
- [x] T03 Ingesta del admin (backend) · claude-backend · verificado con `api/scripts/smoke-ingestas.sh` y a mano (publicar, restaurar, modo producción)
- [ ] T04 Risk Engine OFICIAL-1 · codex-risk · [`PROMPT-codex-risk-engine.md`](../coordination/PROMPT-codex-risk-engine.md)
- [ ] T05 Calibración + `resultados_riesgo.csv` · codex-risk
- [ ] T06 Intervention Engine (plan por zona) · por asignar
- [ ] T06b Simulación what-if por inmueble · codex-risk
- [ ] T07 Plan por zona exportable · por asignar
- [ ] T08 API de lectura (inmuebles, riesgo, zonas, plan, indicadores) · codex-risk (inmuebles/riesgo) + por asignar (plan)
- [x] T09 Mapa interactivo · frontend · MapLibre + deck.gl con datos reales · E2E `web/e2e/flows.spec.ts`
- [x] T10 Lista priorizada, filtros y ficha con simulador · frontend · what-if real (`POST /properties/{id}/simulation`)
- [x] T11 Panel de plan, simulación e indicadores · frontend · `POST /simulations` real: 66 → 4 críticos · [`web/src/features/plan/`](../../web/src/features/plan/)
- [x] T12 Vista del Data Quality Pipeline en la UI · frontend · [`AdminPage.tsx`](../../web/src/features/admin/AdminPage.tsx)
- [~] T12b Validación de edición + dashboard del admin · dashboard y reporte de calidad hechos en `web/src/features/admin/`; el flujo de carga y publicación está en el PR #4 (`/admin/ingestions`) · frontend
- [ ] T13 QA E2E y guion del pitch
- [~] T14 Documento de integración, viabilidad y README de ejecución · borradores en `25` y `26`
### P1
- [ ] T15 Pulido de interfaz · [ ] T16 Notificaciones (Simulation + Twilio) · [ ] T17 Alerta por lluvia · [ ] T18 Ficha familiar · [ ] T19 Costeo · [~] T20 Construcciones nuevas 2026 (la bandera ya existe; falta la lista)
- [~] codex-api-bonus · T16/T17/T18 y meta de T11 · migración y cinco pruebas HTTP verificadas en PostgreSQL; pendiente alta pública de familia por QR · [evidencia](../coordination/codex-api-bonus.md)
### P2
- [-] T21 Capa 2 con datos reales (eliminada, D-027) · [ ] T22 OR-Tools / IA

## 4. Flujos críticos de la demo
- [x] Admin sube el sample → ve embudo 915→910 y errores → publica → restaura una edición anterior (backend)
- [ ] Planificador abre el mapa, ordena por prioridad y abre un inmueble con su explicación
- [ ] Simulación what-if de un inmueble (T06b)
- [ ] Plan por zona + antes/después + población vulnerable en crítico
- [ ] Al menos un bonus funcionando (notificación simulada, alerta por lluvia, ficha familiar o construcciones nuevas)
- [ ] Vista pública con agregados, sin hogares ni ids
- [ ] Arranque limpio con Docker Compose en otra máquina

## 5. Criterios del jurado (qué evidencia hay)
- [ ] Impacto y poblaciones vulnerables (25 %) · indicadores y meta aún sin implementar
- [~] Uso de datos y calidad técnica (25 %) · pipeline y reporte listos; falta modelo explicable implementado
- [ ] Calidad del plan (15 %)
- [~] Viabilidad (15 %) · [`26-viabilidad.md`](26-viabilidad.md)
- [~] Interoperabilidad (10 %) · OpenAPI + GeoJSON · [`openapi.yaml`](../contracts/openapi.yaml)
- [~] Privacidad (10 %) · roles y soft delete implementados; falta vista pública agregada
- [ ] Bonus (+5) · al menos uno funcionando

## 6. Documentación (SDD)
- [x] Reto oficial resumido y cifras del sample verificadas · [`24`](24-reto-oficial-y-sample.md)
- [x] Decisiones D-016 a D-031 · [`DECISIONS.md`](../../DECISIONS.md)
- [x] Roles, vistas y RBAC · [`27`](27-roles-vistas-rbac.md)
- [x] ADR, diagramas y contratos alineados · [`docs/adr`](../adr/README.md), [`docs/diagrams`](../diagrams/README.md), [`docs/contracts`](../contracts/openapi.yaml)
- [~] UX/UI · [`28`](28-ux-ui-decisiones.md) en construcción (otro hilo)
- [~] Auditoría del SDD · contradicciones corregidas; `AUDITORIA-SDD.md` con la tabla original
- [ ] Matriz de trazabilidad actualizada con los IDs finales
- [x] Coordinación entre agentes · [`docs/coordination/`](../coordination/BOARD.md)

## 7. Pendientes que necesitan a Susie
- [ ] Probar Docker Compose y el Dockerfile con Python (no hay Docker donde trabajó Claude)
- [ ] Confirmar commit/push y la rama (no se ha hecho ningún commit)
- [ ] Credenciales de Twilio y número de prueba (solo para el bonus de notificaciones)
- [ ] Información adicional sobre los roles (P-08 del documento 27)
