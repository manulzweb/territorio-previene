# API (NestJS + Better Auth)

Core de negocio de Territorio Previene (D-026). Roles y permisos: `docs/sdd/27-roles-vistas-rbac.md`.

- **T00 (hecho):** NestJS, Better Auth con plugin `admin` (RBAC de 5 roles: `admin`, `planificador`, `campo`, `familia`; `publico` es el visitante anónimo), sin registro libre, **sin borrado físico** (solo desactivar con `ban`, D-030), un admin no desactiva a otro admin.
- **T03 (hecho):** ediciones de datos. El admin sube los 3 archivos, NestJS ejecuta el pipeline Python (`api/pipeline/`) y guarda la edición **en revisión** con su reporte en Postgres; luego publica (modal en simulación; en producción justificación obligatoria si hay problemas graves), rechaza con motivo o restaura una edición anterior. Nunca se bloquea la publicación. Detalle de errores solo de inmuebles (nunca hogares). KPIs básicos en `/api/admin/kpis`. Auditoría en la tabla `auditoria`.
- Pendiente: Risk Engine (T04/T05, `src/risk/`, agente Codex), plan (T06), simulación what-if (T06b), invitación de familia con UUID v7 (P1).

## Arranque local
```
cp .env.example .env            # y completar
docker compose up -d db         # desde la raíz del repo
npm ci && npm run build
npm run auth:migrate            # tablas de Better Auth + sql/*.sql (ediciones, inmuebles, hogares, zonas, auditoría)
ADMIN_EMAIL=... ADMIN_PASSWORD=... npm run seed:admin
# El pipeline necesita Python con pandas/geopandas: pip install -e ./pipeline  (o PIPELINE_PYTHON / PIPELINE_SRC)
npm start                       # http://localhost:3000/api/health
bash scripts/smoke-rbac.sh      # prueba de humo
```
Las rutas de autenticación quedan en `/api/auth/*` (Better Auth) y las del negocio en `/api/*`.
