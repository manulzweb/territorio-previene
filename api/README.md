# API (NestJS + Better Auth)

Core de negocio de Territorio Previene (D-026). Roles y permisos: `docs/sdd/27-roles-vistas-rbac.md`.

- **T00 (hecho):** NestJS, Better Auth con plugin `admin` (RBAC de 5 roles: `admin`, `planner`, `field`, `family`; `public` es el visitante anónimo), sin registro libre, **sin borrado físico** (solo desactivar con `ban`, D-030), un admin no desactiva a otro admin.
- **T03 (hecho):** ediciones de datos. El admin sube los 3 archivos, NestJS ejecuta el pipeline Python (`api/pipeline/`) y guarda la edición **en revisión** con su reporte en Postgres; luego publica (modal en simulación; en producción justificación obligatoria si hay problemas graves), rechaza con motivo o restaura una edición anterior. Nunca se bloquea la publicación. Detalle de errores solo de inmuebles (nunca hogares). Rutas `/api/ingestions` (contrato v1.0.0). Al publicar o restaurar se calcula el riesgo de la edición (`RiskService.computeIngestion`); si falla, la edición queda publicada y la respuesta trae `risk.status = failed`. KPIs en `/api/admin/kpis`. Auditoría en la tabla `audit_log`.
- Nombres de código, tablas y rutas en inglés: `docs/coordination/NAMING.md`.

## Arranque local
```
cp .env.example .env            # y completar
docker compose up -d db         # desde la raíz del repo
npm ci && npm run build
npm run auth:migrate            # Better Auth + migraciones versionadas sql/NNN_*.sql (tabla schema_migration)
ADMIN_EMAIL=... ADMIN_PASSWORD=... npm run seed:admin
# El pipeline necesita Python con pandas/geopandas: pip install -e ./pipeline  (o PIPELINE_PYTHON / PIPELINE_SRC)
npm start                       # http://localhost:3000/api/health
bash scripts/smoke-rbac.sh      # prueba de humo RBAC
SAMPLE_DIR=... bash scripts/smoke-ingestions.sh   # carga, publica y verifica el riesgo calculado
```
Las rutas de autenticación quedan en `/api/auth/*` (Better Auth) y las del negocio en `/api/*`.

## Migraciones (`sql/`)
| Archivo | Qué hace |
|---|---|
| `001_ingestions.sql` | Esquema en inglés (`ingestion`, `property`, `household`, `zone_feature`, `audit_log`). Si encuentra el esquema viejo en español lo **renombra en su lugar** y traduce estados y amenazas, sin perder datos. |
| `002_risk.sql` | `risk_calibration`, `risk_result` (motor de riesgo). |
| `003_bonos.sql` | Familia y notificaciones (codex-api-bonus). |
| `004_roles_english.sql` | Migra `user.role`: `planificador`→`planner`, `campo`→`field`, `familia`→`family`. |
| `008_message_queue.sql` | Cola de mensajes: `message_dispatch`, `outbound_message` (sin teléfonos ni correos completos) y canal `email` en `family_consent`. |
| `005_legacy_views.sql` | **Temporal:** vistas con los nombres viejos (`ingesta`, `inmueble`, `hogar`, `zona_elemento`, `auditoria`) para el código aún no migrado. Borrar cuando codex-api-bonus migre. |

Cada archivo se aplica una sola vez y queda en `schema_migration` (versión, nombre, checksum). Un cambio en un archivo ya aplicado no se re-ejecuta: se agrega un archivo nuevo.

## Cola de mensajes y plantillas (`src/messaging/`)
- **Cola:** BullMQ sobre Redis (`REDIS_URL`, el mismo de las sesiones). Un trabajo por hogar y canal, con prioridad por nivel de riesgo (crítico = 1), reintentos con backoff exponencial (`MESSAGE_MAX_ATTEMPTS`, `MESSAGE_BACKOFF_MS`) y límite de envíos por minuto (`MESSAGE_RATE_PER_MINUTE`). Sin `REDIS_URL` usa una cola en memoria con la misma semántica (solo desarrollo; en `APP_MODE=production` falla al arrancar).
- **Ley 1581:** quién recibe cada canal lo decide `ConsentService` (registro `consent_record`, el mismo de `POST /api/consent/check`): consentimiento explícito, el del censo para SMS/WhatsApp salvo `CONSENT_STRICT=true`, y la revocación siempre gana. El email exige registro explícito. Se vuelve a revisar justo antes de enviar: si se retiró, el mensaje queda `cancelled`.
- **Proveedores:** solo simulados (`sent_simulated`); nada sale a personas reales. `MESSAGE_SIMULATED_FAILURE_RATE` provoca fallos para mostrar los reintentos.
- **Plantillas:** email responsive en MJML (`templates/email-layout.ts`) con una variante por nivel, compilado a HTML con `npm run templates:build` (MJML es solo dependencia de desarrollo; una prueba verifica que el HTML versionado esté al día). SMS de un solo segmento GSM-7 con enlace a `/familia`.
- **Endpoints:** `POST /api/messages/dispatch`, `GET /api/messages/dashboard`, `GET /api/messages`, `GET /api/messages/:id`, `POST /api/messages/:id/retry`, `GET /api/messages/templates`, `GET /api/messages/templates/:channel/:level/preview` (ver `docs/contracts/openapi.yaml`).
- **Pruebas con Redis y Postgres reales:** `MESSAGE_PG_URL=<base migrada y vacía> MESSAGE_REDIS_URL=redis://... npx vitest run test/messaging`.

## Invitaciones familiares y códigos QR (`src/family/`)
- **Seguridad:** el QR solo codifica una URL con un token UUID v7 de un solo uso en el fragmento (`#invitation=`), sin datos personales; la base guarda únicamente su hash SHA-256. Vence a las 168 h. Generar una nueva invitación revoca la vigente del hogar (regenerar). Los tokens nunca se escriben en la auditoría (`invitation.issue`, `invitation.issue_batch`, `invitation.revoke` solo guardan parámetros de ruta).
- **Rutas:** `POST /api/households/:id/invitation`, `GET /api/households/:id/invitations`, `GET|POST /api/zones/:id/invitations` (resumen por estado y lote de hasta 100 tarjetas), `POST /api/invitations/:id/revoke`, `GET /api/invitations/:token/status` (anónima, sin datos personales). Estados: `active`, `used`, `expired`, `revoked`. Generar: planeación; consultar y revocar: planeación y admin.
- **Límites:** `INVITATION_ISSUE_PER_MINUTE` (por usuario, 300) y `INVITATION_PUBLIC_PER_MINUTE` (por IP, 30) → 429 `RATE_LIMITED`. Detrás de nginx se usa `TRUST_PROXY` (por defecto loopback y redes privadas).
- **PDF:** cada reporte de zona lleva un QR vectorial a `/public?zone=<id>` (`PUBLIC_APP_URL` o el primer origen de confianza).
- **Pruebas:** `INVITATIONS_TEST_DISPOSABLE_DB=1 node --test test/family/invitations.e2e.cjs` (base desechable migrada con `npm run auth:migrate`).
