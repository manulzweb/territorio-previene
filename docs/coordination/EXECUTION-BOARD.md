# EXECUTION-BOARD · PrevIA

Dueño: `claude-orchestrator`. Actualizado: 2026-12-09 13:05 (hora Colombia). `BOARD.md` sigue siendo el registro de rutas y peticiones; este tablero lleva el estado de ejecución, la evidencia y el revisor. Estados de tarea: TODO, READY, IN_PROGRESS, SELF_REVIEW, PEER_REVIEW, CHANGES_REQUESTED, INTEGRATION, VERIFICATION, DONE, BLOCKED. Estados de módulo: NOT_STARTED, PARTIAL, IMPLEMENTED, INTEGRATED, VERIFIED, BLOCKED.

## Estado del repositorio (Fase 0)
- `HEAD` = `21a3351` (commit vacío) en `main`, `develop` y `feature/api-alertas-notificaciones` (rama activa en la carpeta). Todo el proyecto está **sin seguimiento**.
- `origin/claude/project-thread-9bz05l` tiene trabajo que **no está** en la carpeta: núcleo de riesgo (`267a6d4`, `api/src/risk/*`) y `web/` más nuevo (`fd82834`: comunicaciones, ficha de familia, meta en indicadores).
- `openapi.yaml` 0.4.0 en la carpeta (staged). Migración a inglés v1.0.0 en curso por `claude-contract`; `NAMING.md` aún no existe.
- Host sin Node; Docker Desktop y Python 3.12 disponibles.

## Módulos (evidencia: `claude-qa.md`, 2026-12-09 ~14:10 hora Colombia)
| Módulo | Estado | Evidencia / motivo |
|---|---|---|
| Pipeline de datos (`api/pipeline`) | **VERIFIED** | revisión independiente: 915/910/5/3/6/37/1220/4560/14/41 salen de la salida; 0 huérfanos; sin teléfonos; pytest 3/3 |
| Ediciones/ingesta (`api/src/ingestas`) | IMPLEMENTED | smoke no reproducido (la imagen no compila) |
| Auth/RBAC (`api/src/auth`) | IMPLEMENTED | auditoría de seguridad: 2 BLOCKER (despliegue real), 5 HIGH |
| Risk Engine | PARTIAL | núcleo 1.1.0-sdd09 corrige F-01…F-04; integración NestJS en curso |
| Intervention/plan (`api/src/plan`) | IMPLEMENTED (BLOCKED) | vitest 39/39 contra puerto falso; falta `risk_result` |
| Simulación | IMPLEMENTED (BLOCKED) | mismo motivo |
| Alertas | BLOCKED | TS2345 en `alertas.controller.ts:28-31` rompe `tsc` y la imagen |
| Notificaciones | IMPLEMENTED | — |
| Ficha de familia | PARTIAL | `PUT` vs `POST` de consentimiento; sin invitación |
| API de lectura | PARTIAL | `/zones` y `/public/aggregates` en curso; `/properties*` en integración de riesgo |
| Frontend shell + mapa | IMPLEMENTED (SIMULATED) | solo contra MSW; typecheck no terminó por caída de Docker |
| Integración frontend ↔ API | BLOCKED | contrato v1.0.0 en inglés vs rutas en español en API y web |
| Docker / compose | BLOCKED | imagen API no compila; `nginx.conf:9` quita `/api` |
| CI | PARTIAL | solo `web-ci.yml` |

## Tareas del ciclo 1
| ID | Agente | Prioridad | Estado | Dependencias | Archivos autorizados | Revisor |
|---|---|---|---|---|---|---|
| ORQ-00 Auditoría y tableros | claude-orchestrator | P0 | IN_PROGRESS | — | `docs/coordination/{EXECUTION-BOARD,DEPENDENCIES,QUALITY-GATES}.md` | Susie |
| QA-01 Gates A, B, C parcial y F | claude-qa | P0 | IN_PROGRESS | — | `docs/coordination/claude-qa.md` | orquestador |
| PR-01 Trazabilidad reto y rúbrica | claude-product-review | P0 | IN_PROGRESS | — | `docs/coordination/TRACEABILITY.md` | orquestador |
| GIT-00 Commit base en `develop` + traer rama remota | claude-orchestrator | P0 | DONE | aprobado por Susie | `develop` = `56abfc2` (local, sin push) | Susie |
| T04/F-01…F-04 perfil SDD 09 (núcleo puro) | hilo «Verificar y testear el motor de riesgo» | P0 | PEER_REVIEW | — | `origin/claude/project-thread-7zlb3u` `43ed272` | claude-plan + QA |
| T04-INT Persistencia `risk_result`, `RiskService.computeEdition`, `/properties*`, `/results.csv` | claude-risk-integration | P0 | IN_PROGRESS | 43ed272 | worktree `.worktrees/risk-engine`, rama `feature/risk-engine-v1.1` | claude-plan + QA |
| CON-01 Contrato en inglés + NAMING | claude-contract | P0 | VERIFICATION | — | `openapi.yaml` v1.0.0, `NAMING.md` | QA + frontend |
| T08 `/zones`, `/public/aggregates` | claude-read-api | P0 | IN_PROGRESS | CON-01; lee `risk_result` por puerto | worktree `.worktrees/read-api`, rama `feature/read-api` | security + QA |
| T16–T18 bonus | codex-api-bonus | P1 | IN_PROGRESS | contrato | `api/src/{alertas,notificaciones,familia}` | security + QA |

## Revisores cruzados
Data → Risk + QA · Backend → Security + QA · Risk → Plan + QA · Plan → Risk + Product · Frontend → GIS + Product · Alerts → Security + QA · DevOps → Backend + QA.

## Decisiones humanas
- 2026-12-09 · Perfil de riesgo: base SDD 09 (408/315/121/66), informado por coordinación.
- Pendiente: commit base y estrategia de ramas (GIT-00).
