# QUALITY-GATES

Dueño: `claude-orchestrator`. Una tarea P0 no pasa a DONE con hallazgos BLOCKER, CRITICAL o HIGH abiertos. Ningún agente aprueba su propio trabajo. La evidencia es un comando reproducible con su resultado, no una afirmación.

El host no tiene Node: todo lo de Node/pnpm se ejecuta en contenedores `node:22-bookworm-slim` sobre una copia del código (nunca montar el repo con escritura).

| Gate | Qué se comprueba | Comando de referencia | Estado |
|---|---|---|---|
| A · Estático | `tsc` estricto (api, web), ESLint, Prettier, build, OpenAPI válido | `npm ci && npx tsc --noEmit && npm test && npm run build` (api) · `pnpm install --frozen-lockfile && pnpm typecheck && pnpm lint && pnpm test && pnpm build` (web) · lint de `openapi.yaml` | en verificación (`claude-qa.md`) |
| B · Dominio | 915→910, 5 duplicados, 3 coordenadas, 6 barrios, 37 imputados marcados, 1.220 hogares, 4.560 personas, 14 zonas, 41 construcciones 2026, integridad referencial; riesgo determinista 0–100; aportes recomponen el puntaje; calibración fija en antes/después; no doble conteo | pipeline sobre el sample + pruebas del motor y del plan | en verificación |
| C · API | Solo edición publicada; 401/403 por rol; campo limitado a su zona; familia a su hogar; público solo agregados; errores homogéneos; rutas = contrato | `smoke-rbac.sh`, `smoke-ingestas.sh`, comparación controladores ↔ `openapi.yaml` | en verificación |
| D · Frontend | Build, navegación por rol, carga/error/vacío, filtros, selección mapa↔tabla, responsive, axe, consola limpia, sin MSW en producción | `pnpm test`, `pnpm test:e2e` | pendiente de API real |
| E · E2E | Los 20 pasos del flujo (admin carga y publica → planificador mapa, explicación, plan, simulación, vulnerables, alertas, notificación simulada → campo → familia → público) | Playwright contra `docker compose` | bloqueado por T04/T08 |
| F · Despliegue | Entorno limpio, `docker compose up`, migraciones, healthchecks, seed admin, smoke tests | `docker compose -p previa-qa --env-file <tmp> up -d --build` | en verificación |

## Ciclo por tarea
Implementación → self-review (correctitud, ingeniería, prueba funcional) → revisión cruzada (ver tabla de revisores en `EXECUTION-BOARD.md`) → corrección → integración → gate. Máximo 3 ciclos sin progreso; después se cambia el enfoque o se escala.
