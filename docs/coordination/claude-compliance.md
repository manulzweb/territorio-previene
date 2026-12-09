# claude-compliance · log

## 2026-12-09 · Auditoría, reportes PDF, visitas de campo y consentimiento Ley 1581 (rama `feature/audit-reports-field`)

**Qué hice**
- **Bitácora de auditoría** (`api/src/audit/`): interceptor global que registra toda escritura de `admin`, `planner` y `field` (y las descargas marcadas con `@Audited`), con resultado (`success`/`failure`) y código HTTP. Un hook de Better Auth registra la administración de usuarios (`/admin/*`) y los inicios de sesión del personal. Nunca guarda cuerpos de petición, contraseñas, contactos ni texto libre. `audit_log` es solo inserción (trigger que rechaza `UPDATE` y `DELETE`).
- **Visitas de campo** (`api/src/field/`): asignación de una zona por funcionario (`PUT /users/{userId}/zone`), agenda de pendientes por prioridad de riesgo (crítico, construcción 2026 sin visita, dato imputado en alto), registro con ubicación obligatoria y distancia al inmueble (alerta si supera 150 m más la precisión del GPS, con tope de 100 m), hasta 3 fotos por visita validadas por *magic bytes* y sin EXIF/XMP/textos, anulación con *soft delete*.
- **Consentimiento Ley 1581** (`api/src/consent/`): aviso de privacidad versionado (`consent_policy`), registro solo inserción (`consent_record`) con versión del aviso, origen y visita; captura en campo; historial por hogar; verificación previa al envío. Lo que la familia cambia en el portal (`family_consent`) se copia al registro con un trigger, sin tocar `src/family/`.
- **Reportes PDF** (`api/src/reports/`): por zona y de todas las zonas, con distribución del riesgo (hoy y proyectada), las cuatro medidas (R1–R4), meta de reducción, sensibilidad, costo de referencia y los 15 inmuebles priorizados (sin datos personales). Fuente Liberation Sans (SIL OFL) en `api/data/fonts/` para que se vean tildes, flechas y ≤/≥.
- **Web** (`web/src/features/compliance/`, Tailwind): `/admin/audit` (bitácora con filtros, paginación y CSV), `/planificador/reports` (PDF por zona), `/planificador/field-team` (asignación de zonas y revisión de visitas con fotos), `/campo` (agenda, registro con GPS y fotos, captura de consentimiento con el aviso).

**Contratos**
- Migración `api/sql/009_audit_visits_consent.sql` (008 porque `008_message_queue.sql` ya existe en `feature/message-queue`). Tablas: `field_assignment`, `field_visit`, `field_visit_photo`, `consent_policy`, `consent_record`; columnas nuevas en `audit_log`: `actor_role`, `entity_type`, `entity_id`, `outcome`.
- `docs/contracts/openapi.yaml`: tags `audit`, `field`, `consent`, `reports`; `Visit` y `NewVisit` ampliados (`lat` y `lon` ahora obligatorios en `NewVisit`); `ErrorCode` añade `FIELD_ZONE_NOT_ASSIGNED`; `assignFieldZone` devuelve `FieldAssignment`.
- **Para la cola de mensajes:** `ConsentModule` exporta `ConsentService` con `check(items)`, `canMessage(householdId, channel)` y `checkZone(zoneId, channel)`. `POST /api/consent/check` expone lo mismo por HTTP. Base de cada decisión: `explicit`, `imported`, `revoked`, `outdated_policy`, `no_consent`, `household_not_found`. La revocación siempre gana. Email siempre exige registro explícito. `CONSENT_STRICT=true` bloquea también `imported` y `outdated_policy`.

**Cómo probar**
- `cd api && npx vitest run` (unitarias, incluye `test/field/units.test.ts`).
- De punta a punta con Postgres desechable y el sample: `npm run build`, migrar, y `DATABASE_URL=... AUDIT_FIELD_TEST_DB_DISPOSABLE=1 PIPELINE_PYTHON=<python con pandas y geopandas> node --test test/field/audit-reports-field.e2e.cjs` (`REPORT_OUT_DIR=/tmp` guarda los PDF).
- `cd web && pnpm exec vitest run src/features/compliance`.

**Abierto**
- La UI usa clases Tailwind, pero Tailwind aún no está instalado en `web/` (rama `feature/web-tailwind` pendiente): hasta su merge las pantallas se ven sin estilos.
- `/me` todavía devuelve `zoneId: null`; la zona del funcionario sale de `GET /field/assignment`. claude-backend puede leer `field_assignment` en `/me`.
- `GET /zones` y `GET /properties` aún no filtran por la zona del funcionario de campo (TODO de `territory.controller.ts`).
- El estado estructural observado en la visita no recalcula el riesgo; queda como evidencia para la siguiente edición de datos.
- El texto del aviso de privacidad (`consent_policy` 2026-12-v1) es un borrador: debe revisarlo la oficina jurídica de la Alcaldía antes de producción.
