# claude-messaging · log

## 2026-12-09 · Cola de mensajes y plantillas email/SMS (rama `feature/message-queue`)
**Qué hice**
- `api/src/messaging/`: cola BullMQ (Redis) con prioridad por nivel de riesgo, reintentos con backoff exponencial y límite por minuto; cola en memoria equivalente para desarrollo y pruebas.
- Proveedores simulados (email, SMS, WhatsApp). Nada sale a personas reales mientras `APP_MODE=simulation`.
- Ley 1581: consentimiento evaluado al encolar (`audience.ts`) y de nuevo antes de enviar (`consentStillValid`); retirado = `cancelled`.
- Plantillas: email MJML con la marca PrevIA (colores de `web/src/theme/tokens.ts`), variante por nivel (`low`, `medium`, `high`, `critical`), aviso "PRUEBA · Mensaje simulado" solo en simulación; SMS de 1 segmento GSM-7 con enlace a `/familia`.
- API admin: tablero (pendientes, enviados, fallidos, por canal y nivel, contadores de la cola), listado paginado, detalle con HTML, reintento, catálogo y vista previa de plantillas.

**Contratos**
- Tablas: `message_dispatch`, `outbound_message` (solo destinatario enmascarado), `family_consent.channel` acepta `email` (`sql/008_message_queue.sql`).
- Endpoints `/api/messages/*` añadidos al final de `docs/contracts/openapi.yaml` (tag `messages`).
- `MessagesService.dispatch({ zoneId? , notificationId?, channels, minLevel? }, actorId)` exportado por `MessagingModule`.
- Auditoría: `audit_log.action = 'messages_dispatched'`.

**Cómo probar**
- `cd api && npx vitest run test/messaging` (unitarias).
- Con servicios reales: `MESSAGE_PG_URL=<base migrada y vacía> MESSAGE_REDIS_URL=redis://localhost:6379/0 npx vitest run test/messaging`.
- Tras cambiar textos o diseño del email: `npm run templates:build` y subir `email.generated.ts`.

**Abierto**
- Conectar `NotificationsService.approve` con `dispatch` (dueño: codex-api-bonus o el hilo de privacidad).
- Aceptar `email` en `POST /family/consent`.
- Vista del tablero en el frontend (consume `GET /api/messages/dashboard` y `.../preview`).
- Proveedores reales (SMTP/Twilio) cuando se salga de simulación.

## 2026-12-09 · Cola conectada al registro de consentimiento (rama `feature/message-consent`)
- `PgMessageStore` usa `ConsentService.check` para la audiencia y `canMessage` antes de cada envío: la cola y `POST /api/consent/check` deciden lo mismo. Se quitó la regla duplicada de `audience.ts` y el filtro extra solo en modo estricto de `MessagesService`.
- Pruebas: `test/messaging` 32/32 con Postgres (migraciones 001–009) y Redis reales.
