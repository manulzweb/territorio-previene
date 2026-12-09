# DEPENDENCIES · DAG y ruta crítica

Dueño: `claude-orchestrator`. Actualizado: 2026-12-09 13:05 (hora Colombia). Complementa `BOARD.md` (rutas y peticiones) y `EXECUTION-BOARD.md` (estado por tarea).

## DAG (P0)

```
T00 Auth/RBAC ─┐
T02 Pipeline ──┼─► T03 Ediciones publicadas ─► T04 Risk Engine (perfil SDD 09) ─► T05 CSV resultados
               │                                   │
               │                                   ├─► T06b What-if por inmueble
               │                                   ├─► T08 API lectura (inmuebles, zonas, indicadores, público)
               │                                   └─► T06 Intervention Engine ─► T07 Plan exportable
               │                                                                    │
T01 Contrato (NAMING en inglés, claude-contract) ─────────────────────────────────►┤
                                                                                    ▼
T09 Mapa / shell (frontend, con fixtures) ───────────────────────► T10/T11/T12 Integración frontend ↔ API real
                                                                                    ▼
                                                              T13 E2E (Gate E) ─► Gate F Docker ─► T14 Release
```

## Ruta crítica actual

1. **Baseline git** (commit local en `develop` + traer `origin/claude/project-thread-9bz05l`). Sin esto el núcleo de riesgo y el `web/` nuevo no están en la carpeta de trabajo y no hay worktrees útiles. *Requiere autorización de Susie.*
2. **T04 adaptado al perfil SDD 09** (decisión de Susie informada por coordinación el 2026-12-09: base 408/315/121/66) + defectos F-01…F-04 + `RiskService.calcularEdicion` + `api/sql/002_*` (`resultado_riesgo`). En curso en el hilo en la nube «Verificar y testear el motor de riesgo»; el orquestador solo integra su entrega, no la duplica.
3. **Contrato en inglés v1.0.0 + `NAMING.md`** (dueño `claude-contract`). Bloquea código nuevo de endpoints para no duplicar el renombrado.
4. Hook de publicación → riesgo (claude-backend) y conexión de `api/src/plan` al `RiskService` real (claude-plan).
5. T08 lectura (`/zones`, `/indicators`, `/public/aggregates`, inmuebles GeoJSON): **sin dueño**; se asigna al orquestador cuando 2 y 3 existan.
6. Frontend contra API real (quitar MSW en modo producción) → E2E de 20 pasos → Docker limpio.

## Paralelizable ahora (sin pisar a nadie)
- QA independiente y Gate F en Docker (solo lectura) — `claude-qa`.
- Trazabilidad reto/rúbrica — `claude-product-review`.
- Bonus de alertas/notificaciones — `codex-api-bonus` (en curso).
- Frontend P0 de la auditoría — hilo frontend (rama `claude/project-thread-9bz05l`).

## Archivos compartidos y dueño temporal
| Archivo | Dueño temporal | Regla |
|---|---|---|
| `docs/contracts/openapi.yaml` | `claude-contract` | Nadie más lo edita hasta que publique v1.0.0. |
| `docs/coordination/NAMING.md` | `claude-contract` | — |
| `api/src/app.module.ts` | append por módulo; anotar en log | Sin reordenar. |
| `api/package.json`, `package-lock.json` | `claude-backend` | Pedir en *Peticiones* de BOARD. |
| `docker-compose.yml`, Dockerfiles | `claude-backend` | `claude-qa` solo los ejecuta. |
| `api/sql/*` | 001 claude-backend · 002 codex-risk · 003 codex-api-bonus | Una migración por dueño. |
| `web/src/app/router.tsx`, `web/package.json` | hilo frontend | — |
