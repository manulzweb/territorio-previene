# EXECUTION-BOARD · PrevIA

Dueño: `claude-orchestrator`. Actualizado: 2026-12-09 13:05 (hora Colombia). `BOARD.md` sigue siendo el registro de rutas y peticiones; este tablero lleva el estado de ejecución, la evidencia y el revisor. Estados de tarea: TODO, READY, IN_PROGRESS, SELF_REVIEW, PEER_REVIEW, CHANGES_REQUESTED, INTEGRATION, VERIFICATION, DONE, BLOCKED. Estados de módulo: NOT_STARTED, PARTIAL, IMPLEMENTED, INTEGRATED, VERIFIED, BLOCKED.

## Estado del repositorio (Fase 0)
- `HEAD` = `21a3351` (commit vacío) en `main`, `develop` y `feature/api-alertas-notificaciones` (rama activa en la carpeta). Todo el proyecto está **sin seguimiento**.
- `origin/claude/project-thread-9bz05l` tiene trabajo que **no está** en la carpeta: núcleo de riesgo (`267a6d4`, `api/src/risk/*`) y `web/` más nuevo (`fd82834`: comunicaciones, ficha de familia, meta en indicadores).
- `openapi.yaml` 0.4.0 en la carpeta (staged). Migración a inglés v1.0.0 en curso por `claude-contract`; `NAMING.md` aún no existe.
- Host sin Node; Docker Desktop y Python 3.12 disponibles.

## Módulos (preliminar; se reemplaza con la evidencia de `claude-qa.md`)
| Módulo | Estado | Evidencia / motivo |
|---|---|---|
| Pipeline de datos (`api/pipeline`) | IMPLEMENTED → verificando | CHECKLIST declara 915→910 verificado por claude-backend; revisión independiente en curso |
| Ediciones/ingesta (`api/src/ingestas`) | IMPLEMENTED | smoke en log de claude-backend; Docker sin probar |
| Auth/RBAC (`api/src/auth`) | IMPLEMENTED | smoke-rbac declarado; campo por zona pendiente |
| Risk Engine | PARTIAL | solo en rama remota; perfil distinto al decidido; F-01…F-04 abiertos |
| Intervention/plan (`api/src/plan`) | IMPLEMENTED | 39 pruebas declaradas contra puerto; sin `resultado_riesgo` real |
| Simulación | PARTIAL | `POST /simulaciones` en plan; what-if por inmueble depende de T04 |
| Alertas / notificaciones / familia | PARTIAL | codex-api-bonus en curso |
| API de lectura (inmuebles, zonas, indicadores, público) | NOT_STARTED | sin dueño |
| Frontend shell + mapa | IMPLEMENTED (SIMULATED) | solo contra MSW |
| Integración frontend ↔ API | NOT_STARTED | |
| Docker / compose | IMPLEMENTED | nunca ejecutado; verificando |
| CI | PARTIAL | solo `web-ci.yml` |

## Tareas del ciclo 1
| ID | Agente | Prioridad | Estado | Dependencias | Archivos autorizados | Revisor |
|---|---|---|---|---|---|---|
| ORQ-00 Auditoría y tableros | claude-orchestrator | P0 | IN_PROGRESS | — | `docs/coordination/{EXECUTION-BOARD,DEPENDENCIES,QUALITY-GATES}.md` | Susie |
| QA-01 Gates A, B, C parcial y F | claude-qa | P0 | IN_PROGRESS | — | `docs/coordination/claude-qa.md` | orquestador |
| PR-01 Trazabilidad reto y rúbrica | claude-product-review | P0 | IN_PROGRESS | — | `docs/coordination/TRACEABILITY.md` | orquestador |
| GIT-00 Commit base en `develop` + traer rama remota | claude-orchestrator | P0 | BLOCKED | autorización de Susie | git local, sin push | Susie |
| T04/F-01…F-04 perfil SDD 09 | hilo «Verificar y testear el motor de riesgo» | P0 | IN_PROGRESS | — | `api/src/risk`, `api/test/risk` | claude-plan + QA |
| CON-01 Contrato en inglés + NAMING | claude-contract | P0 | IN_PROGRESS | — | `openapi.yaml`, `NAMING.md` | QA + frontend |
| T08 API de lectura | por asignar (orquestador) | P0 | TODO | T04, CON-01 | nuevo módulo en `api/src/` | security + QA |
| T16–T18 bonus | codex-api-bonus | P1 | IN_PROGRESS | contrato | `api/src/{alertas,notificaciones,familia}` | security + QA |

## Revisores cruzados
Data → Risk + QA · Backend → Security + QA · Risk → Plan + QA · Plan → Risk + Product · Frontend → GIS + Product · Alerts → Security + QA · DevOps → Backend + QA.

## Decisiones humanas
- 2026-12-09 · Perfil de riesgo: base SDD 09 (408/315/121/66), informado por coordinación.
- Pendiente: commit base y estrategia de ramas (GIT-00).
