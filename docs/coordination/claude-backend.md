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
