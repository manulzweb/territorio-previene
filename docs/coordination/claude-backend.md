# Log · claude-backend

## 2026-12-09 · T00, T02, T03 (HECHO)
**Qué existe**
- `api/pipeline/` (Python): Data Quality Pipeline. `python -m territorio.pipeline <dir> --out <dir>`. Pruebas: `TP_SAMPLE_DIR=<sample> pytest`.
- `api/` (NestJS 11, TypeScript, módulos CJS que importan paquetes ESM; imports locales con `.js`):
  - Auth: Better Auth + plugin `admin`, 5 roles (ver `api/src/auth/roles.ts`), sin registro libre, **sin borrado físico** (solo `ban` = desactivar), un admin no desactiva a otro admin.
  - Ediciones de datos (`api/src/ingestas/`): `POST /api/ingestas` (multipart: `inmuebles`, `hogares`, `zonas`), `GET /api/ingestas`, `GET /api/ingestas/:id`, `GET /api/ingestas/:id/errores`, `POST /api/ingestas/:id/publicar|rechazar|restaurar`, `GET /api/admin/kpis`. Solo `admin`.
  - Modo `APP_MODE=simulation|production`: en producción, publicar con problemas graves exige `justificacion` (422 `JUSTIFICACION_REQUERIDA`). Nunca se bloquea.
  - SQL: `api/sql/001_ediciones.sql` (tablas `ingesta`, `inmueble`, `hogar`, `zona_elemento`, `auditoria`). Se aplica con `npm run auth:migrate`.
- Pruebas: `api/scripts/smoke-rbac.sh`, `api/scripts/smoke-ingestas.sh` (requieren API + Postgres + Python con pandas/geopandas).

**Contratos:** ver *Contratos vigentes* en `BOARD.md`.
**Abierto:** hook para calcular riesgo al publicar (espera `RiskService`). Docker (Dockerfile con Python + compose) sin probar.

## 2026-12-09 · Backend en inglés + hook de riesgo (rama `feature/backend-english`, HECHO, sin push)
Base: `feature/risk-engine-v1.1` (9403e51), porque el hook necesita `RiskService`. Al fusionar esta rama entra también la del motor.

**Qué cambió**
- **Roles** (`api/src/auth/roles.ts`): `admin`, `planner`, `field`, `family` (+ `public` anónimo). Permisos renombrados en inglés. `defaultRole: family`. Migración de datos `sql/004_roles_english.sql`. Para no dejar en 403 a los módulos de codex-api-bonus, cambié **solo la cadena del rol** en sus `@Roles(...)` (`alertas`, `indicadores`, `notificaciones`, `familia`). `plan.controller.ts` no lo toqué: `feature/plan-english` ya usa `planner`/`field`.
- **Esquema** (`sql/001_ingestions.sql`, reemplaza `001_ediciones.sql`): `ingestion`, `property`, `household`, `zone_feature`, `audit_log`, columnas y estados según NAMING §9 (`in_review`, `published`, `replaced`, `rejected`, `failed`); índice `ingestion_single_published`. Una base vieja en español se renombra en su lugar (probado con la base de pruebas de T03: datos, estados y roles migrados).
- **Migraciones versionadas** (`scripts/migrate.ts`): tabla `schema_migration(version, name, checksum, applied_at)`; cada archivo una vez, en transacción; aviso si un archivo aplicado cambia.
- **Vistas temporales** (`sql/005_legacy_views.sql`): `ingesta`, `inmueble`, `hogar`, `zona_elemento`, `auditoria` sobre las tablas nuevas, con estados y amenazas devueltos en español y `feature.properties` con las claves viejas. Son actualizables (`UPDATE hogar`, `INSERT INTO auditoria` funcionan). Se borran cuando codex-api-bonus migre. `003_bonos.sql`: solo cambié sus `REFERENCES` a `household`/`ingestion`.
- **Ingestas** (`api/src/ingestions/`): rutas del contrato v1.0.0 (`/ingestions`, `/{ingestionId}`, `/errors`, `/publish`, `/reject`, `/restore`; multipart `properties`, `households`, `zones`; cuerpos `confirm`, `justification`, `reason`), respuestas `Ingestion` / `IngestionErrors` / `AdminKpis` en camelCase, errores `{code, message, details}` (`VALIDATION_ERROR`, `NOT_FOUND`, `CONFLICT`, `PIPELINE_FAILED`, `JUSTIFICATION_REQUIRED`). Incluye los cambios de seguridad M-03 (entorno mínimo del proceso Python) y M-04 (texto ≤ 2000, extensiones, límites multipart) de `feature/security-hardening`, para que esa rama no tenga que tocar `ingestas/` (ya no existe).
- **Hook de riesgo:** `publish` y `restore` llaman a `RiskService.computeIngestion(id)` **después del COMMIT**. Si falla, la edición queda publicada, se audita `risk.failed` y la respuesta trae `risk: {status: "failed", code, message}`; si funciona, `risk: {status: "computed", summary}` y se audita `risk.computed`.
- **Riesgo:** `pg-edition.reader.ts` y `pg-risk-result.store.ts` leen las tablas en inglés (los `TODO(claude-backend migration)` quedaron resueltos). `002_risk.sql` referencia `ingestion(id)`.
- **Pipeline:** escribe `quality_report.json` con claves en inglés (contrato `QualityReport`). Los CSV limpios conservan las columnas del reto.
- `/api/me` → `{id, email, role, zoneId}`; pings `/api/admin/ping`, `/api/planner/ping`.

**Nombres nuevos (añadir a NAMING.md §13 al fusionar):** tabla `schema_migration`; `IngestionErrors.records[].problem` ∈ `duplicate_discarded`, `coordinates_corrected`, `neighborhood_normalized`, `imputed_data`, `new_construction_unvisited`; extras de `Ingestion`: `mode`, `severeIssues`, `error`, `risk`; extras de `AdminKpis`: `mode`, `edition.publishedAt`, `platform.activeUsersByRole`, `platform.recentAudit[]`; acciones de auditoría `ingestion.created|failed|published|rejected|restored`, `risk.computed|failed`; claves de pasos del reporte `unresolved`, `noCanonicalForm`, `details`, `propertiesWithImputedData`, `unvisited`, `propertiesWithoutValidZone`, `propertiesWithInconsistentPeople`.

**Verificado (Postgres 16 local, Python 3 con pandas/geopandas, Node 22)**
- `pytest` del pipeline: 4 pasan (incluye el reporte en inglés).
- `tsc --noEmit`: solo los 2 errores previos de `alertas.controller.ts` (codex-api-bonus).
- `vitest`: 8 archivos, 81 pruebas pasan (8 nuevas en `test/ingestions/`).
- Migración en base vacía y en copia de la base vieja; segunda ejecución no re-aplica nada.
- `scripts/smoke-ingestions.sh` contra la API real: embudo 915→910, publicar → riesgo calculado 910 inmuebles (bajo 408, medio 315, alto 121, crítico 66), `GET /properties?level=critical` total 66. Restaurar recalcula. `smoke-rbac.sh` pasa. Usuario `planner`: `/planner/ping` 200, `/properties` 200, `/ingestions` 403. Crear usuario con rol `planificador` → rechazado.
- `GET /api/alertas` (codex-api-bonus) funciona sobre las vistas.

**Pendiente**
- Claves de `property.data` / `household.data` (jsonb) siguen con nombres del reto: codex-api-bonus lee `datos->>'canal_contacto_preferido'`. Se traducen cuando migre ese módulo (el motor ya acepta ambas).
- Paquete Python `territorio.pipeline` → `territory.pipeline` (NAMING §1): lo dejo para no romper los comandos de la regresión del motor.
- Zona del usuario `field` en la sesión (`zoneId` sale `null` hasta `PUT /users/{userId}/zone`).
- Docker sin probar aquí.
