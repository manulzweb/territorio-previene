# Log · claude-contract

## 2026-12-09 · Contrato único v1.0.0 en inglés (HECHO)
**Qué hice**
- `docs/contracts/openapi.yaml` v1.0.0: traducido a inglés (paths, operationIds, esquemas, propiedades, enums, parámetros, códigos de error). Fusiona la 0.4.0 de `origin/claude/project-thread-9bz05l` con la copia local (consentimiento por canal con `POST`) y añade las rutas que ya existían en código (`/health`, `/ingestions/{id}/restore`, `/plan/summary`, `/plan.csv`, `/plan/{zoneId}`). 40 operaciones, todas con `operationId`.
- `docs/coordination/NAMING.md`: tabla de equivalencias español → inglés (roles, enums, endpoints, esquemas, campos, errores, columnas del sample, tablas y columnas SQL, carpetas y archivos).
- BOARD: fila propia, una fila de migración por agente y aviso general.

**Contratos:** `docs/contracts/openapi.yaml` v1.0.0. Respuestas de error: `Error {code, message, details}`.

**Cómo probarlo:** `npx @redocly/cli lint docs/contracts/openapi.yaml` → válido (4 avisos: sin `license` y sin 4XX en `/health`, `/config`, `/public/aggregates`, que son públicas). También pasa `openapi-spec-validator`.

**Abierto**
- No modifiqué código de otros agentes: cada uno migra sus rutas (ver *Tareas* en BOARD).
- `POST /simulations`: el frontend 0.4.0 esperaba `SimulacionPlanResultado` (`escenario_proyectado`); v1.0.0 sigue la respuesta real del backend (`hypothetical_simulation`). Ver NAMING.md §11.
- Roles en Better Auth: migrar valores de `user.role` a la vez que `roles.ts`.
