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
| `012_web_push.sql` | Canal `push` en consentimiento y mensajes, y la tabla `push_subscription` (un celular o navegador por fila, borrado lógico). |
| `013_notification_push.sql` | Las alertas (borradores de notificación) también pueden usar el canal `push`. |
| `005_legacy_views.sql` | **Temporal:** vistas con los nombres viejos (`ingesta`, `inmueble`, `hogar`, `zona_elemento`, `auditoria`) para el código aún no migrado. Borrar cuando codex-api-bonus migre. |

Cada archivo se aplica una sola vez y queda en `schema_migration` (versión, nombre, checksum). Un cambio en un archivo ya aplicado no se re-ejecuta: se agrega un archivo nuevo.

## Cola de mensajes y plantillas (`src/messaging/`)
- **Cola:** BullMQ sobre Redis (`REDIS_URL`, el mismo de las sesiones). Un trabajo por hogar y canal, con prioridad por nivel de riesgo (crítico = 1), reintentos con backoff exponencial (`MESSAGE_MAX_ATTEMPTS`, `MESSAGE_BACKOFF_MS`) y límite de envíos por minuto (`MESSAGE_RATE_PER_MINUTE`). Sin `REDIS_URL` usa una cola en memoria con la misma semántica (solo desarrollo; en `APP_MODE=production` falla al arrancar).
- **Ley 1581:** quién recibe cada canal lo decide `ConsentService` (registro `consent_record`, el mismo de `POST /api/consent/check`): consentimiento explícito, el del censo para SMS/WhatsApp salvo `CONSENT_STRICT=true`, y la revocación siempre gana. El email exige registro explícito. Se vuelve a revisar justo antes de enviar: si se retiró, el mensaje queda `cancelled`.
- **Proveedores:** sin credenciales todo es simulado (`sent_simulated`, marcado PRUEBA) y nada sale a personas reales; `MESSAGE_SIMULATED_FAILURE_RATE` provoca fallos para mostrar los reintentos. Con `APP_MODE=production` y credenciales, cada canal pasa a envío real por separado (SMS/WhatsApp con Twilio, correo con Mailtrap); un canal sin credenciales sigue simulado y así se ve en el tablero (`channelModes`).
- **Plantillas:** email responsive en MJML (`templates/email-layout.ts`) con una variante por nivel, compilado a HTML con `npm run templates:build` (MJML es solo dependencia de desarrollo; una prueba verifica que el HTML versionado esté al día). SMS de un solo segmento GSM-7 con enlace a `/familia`.
- **Endpoints:** `POST /api/messages/dispatch`, `GET /api/messages/dashboard`, `GET /api/messages`, `GET /api/messages/:id`, `POST /api/messages/:id/retry`, `GET /api/messages/templates`, `GET /api/messages/templates/:channel/:level/preview` (ver `docs/contracts/openapi.yaml`).
- **Pruebas con Redis y Postgres reales:** `MESSAGE_PG_URL=<base migrada y vacía> MESSAGE_REDIS_URL=redis://... npx vitest run test/messaging`.

## Mensajes reales: Twilio (SMS y WhatsApp) y Mailtrap, SendGrid o Resend (correo)

**Cómo funciona**
- La familia registra su celular en «Su vivienda» (`/family`): número colombiano (+57 3XX…), código de 6 números por mensaje de texto o WhatsApp (vence a los 10 minutos, 5 intentos, 1 código por minuto y 5 por hora por hogar y por número). El código lo envía Twilio Verify si hay `TWILIO_VERIFY_SERVICE_SID`; si no, la API genera el suyo (guardado solo como hash) y lo envía por Twilio.
- El número se guarda cifrado (AES-256-GCM, `PHONE_ENCRYPTION_KEY`) en `family_phone`; las respuestas, los registros de auditoría, `outbound_message` y los datos públicos solo llevan la forma enmascarada (`+57 *** *** 4567`). Quitar el número o anonimizar el hogar (Ley 1581) lo borra.
- Con envío real, un SMS o WhatsApp solo sale hacia un número **verificado** de un hogar con consentimiento del canal (Ley 1581, se revisa otra vez justo antes de enviar). El correo sale hacia el correo de la cuenta familiar. El número enmascarado del censo no sirve para envío real.
- No hay restricción a números de prueba. `TWILIO_ALLOWED_RECIPIENTS` / `EMAIL_ALLOWED_RECIPIENTS` son una red de seguridad opcional para staging: vacíos en producción.
- Estado de entrega de Twilio: `POST /api/webhooks/twilio/status` (firmado con `X-Twilio-Signature`, validado con `TWILIO_AUTH_TOKEN` y la URL exacta `TWILIO_WEBHOOK_BASE_URL/api/webhooks/twilio/status`). Marca `delivered_at` y deja `failed` con el código de error (`twilio_30003`) si no llegó; el tablero cuenta `delivered`. El correo queda en `sent` (Resend no se conecta a este webhook todavía).

**Configurar en Dokploy** (aplicación de la API; las mismas variables están en `docker-compose.yml`)
1. `APP_MODE=production`, `BETTER_AUTH_SECRET`, `PHONE_ENCRYPTION_KEY`, `BETTER_AUTH_URL` y `TWILIO_WEBHOOK_BASE_URL` con el dominio público HTTPS (Twilio debe poder llegar a `/api/webhooks/twilio/status`).
2. Twilio: `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, y `TWILIO_MESSAGING_SERVICE_SID` (o `TWILIO_SMS_FROM`). Opcional `TWILIO_VERIFY_SERVICE_SID`.
   Para SMS con Brevo, usa `SMS_PROVIDER=brevo`, `BREVO_API_KEY`, `BREVO_SMS_SENDER` y opcionalmente `BREVO_ALLOWED_RECIPIENTS`.
3. WhatsApp: `TWILIO_WHATSAPP_FROM` (+ `TWILIO_WHATSAPP_CONTENT_SID` con la plantilla aprobada).
4. Correo: `EMAIL_PROVIDER=mailtrap` + `MAILTRAP_API_TOKEN` + `MAILTRAP_FROM`, o `EMAIL_PROVIDER=sendgrid` + `SENDGRID_API_KEY` + `EMAIL_FROM`, o `EMAIL_PROVIDER=resend` + `RESEND_API_KEY` + `EMAIL_FROM`.
5. Redesplegar y abrir el tablero de mensajes: cada canal debe decir «real». Un canal sin credenciales sigue en «simulación».

Para usar WhatsApp Business Cloud API directamente, define `WHATSAPP_PROVIDER=meta`, `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_TEMPLATE_NAME` y `WHATSAPP_TEMPLATE_LANGUAGE`. El nombre de plantilla debe estar aprobado en Meta y sus variables deben corresponder con zona, nivel y enlace. El adaptador Meta se usa para avisos salientes; la verificación del celular de la familia continúa usando el proveedor de verificación configurado.

**WhatsApp**
- *Sandbox (demostración):* en Twilio Console > Messaging > Try it out > WhatsApp, cada celular de prueba envía «join <palabra>» a +1 415 523 8886 y queda activo 72 horas. `TWILIO_WHATSAPP_FROM=+14155238886` y sin `TWILIO_WHATSAPP_CONTENT_SID`; el texto sale libre. Solo llega a celulares que se unieron.
- *Producción:* remitente propio registrado con Meta Business (WhatsApp Sender en Twilio) y plantilla aprobada. Un aviso que PrevIA inicia fuera de una conversación de 24 horas solo puede ser una plantilla aprobada (categoría Utility). Crear la plantilla en Twilio Content Template Builder con variables `{{1}}` zona, `{{2}}` nivel, `{{3}}` enlace, enviarla a aprobación y poner su SID `HX…` en `TWILIO_WHATSAPP_CONTENT_SID`. La aprobación de Meta suele tardar de minutos a unos días.

**Correo con Twilio Email (SendGrid)**: crear la llave con permiso «Mail Send» y verificar el remitente en SendGrid: *Single Sender Verification* para la demo (un correo, confirmado por enlace) o *Domain Authentication* para producción (registros SPF/DKIM en el DNS). Sin remitente verificado SendGrid responde 403 y el tablero lo explica.

**Correo con Resend (alternativa)**: verificar un dominio propio en Resend (mejor un subdominio, ej. `mail.tudominio.co`) y publicar en su DNS los registros que Resend indica: SPF (TXT), DKIM (TXT/CNAME) y, recomendado, DMARC (`_dmarc` TXT `v=DMARC1; p=none; rua=mailto:...`). Hasta que el dominio figure como «Verified» Resend solo permite enviar a la cuenta propietaria.

**Pruebas:** `npx vitest run` (Twilio y Resend simulados con `fetch` falso). Con Postgres real: `PHONE_PG_URL=<base migrada y vacía> npx vitest run test/phones`.

### Demo con una cuenta de prueba de Twilio (sin pagar)
Qué funciona y qué no con los «free units»:
- **SMS y WhatsApp solo llegan a números verificados.** En una cuenta de prueba Twilio solo envía a números agregados en Console > Phone Numbers > Manage > Verified Caller IDs. Todo SMS lleva el prefijo «Sent from your Twilio trial account -». Si se intenta otro número, el mensaje falla sin reintentos con el error 21608 y el tablero dice «Cuenta de prueba de Twilio: el número destino no está verificado».
- **Número de origen de EE. UU.:** el número gratis de EE. UU./Canadá puede enviar SMS a Colombia solo si se habilita Colombia en Console > Messaging > Settings > Geo permissions (error 21408 si no). Un número de EE. UU. puede tardar o ser filtrado por operadores colombianos; para producción conviene un remitente con cobertura local.
- **Límites:** 100 SMS y 100 WhatsApp en total, 50 por día cada uno, 30 días. Al pasarse, el tablero muestra el motivo (límite de la cuenta) y no reintenta sin fin.
- **Verify:** solo 40 verificaciones gratis. Para la demo conviene NO poner `TWILIO_VERIFY_SERVICE_SID`: el código de confirmación lo genera la API y sale por SMS (cuenta como 1 SMS, no como 1 verificación). El código solo llega a números verificados en Twilio.
- **WhatsApp sandbox:** cada celular debe enviar «join <palabra>» al +1 415 523 8886 y vale 72 horas (error 63015 si no). Sin plantilla; `TWILIO_WHATSAPP_FROM=+14155238886`.
- **Correo:** Twilio Email (SendGrid) da 3.000 correos y 100 por día; con *Single Sender* se puede enviar a cualquier dirección.
- **Sin pasar a cuenta de pago no hay envíos a cualquier familia**: la demo debe usar los celulares verificados de las personas presentes. `TWILIO_ALLOWED_RECIPIENTS` puede contener esos mismos números para evitar errores de dedo.

## Invitaciones familiares y códigos QR (`src/family/`)
- **Seguridad:** el QR solo codifica una URL con un token UUID v7 de un solo uso en el fragmento (`#invitation=`), sin datos personales; la base guarda únicamente su hash SHA-256. Vence a las 168 h. Generar una nueva invitación revoca la vigente del hogar (regenerar). Los tokens nunca se escriben en la auditoría (`invitation.issue`, `invitation.issue_batch`, `invitation.revoke` solo guardan parámetros de ruta).
- **Rutas:** `POST /api/households/:id/invitation`, `GET /api/households/:id/invitations`, `GET|POST /api/zones/:id/invitations` (resumen por estado y lote de hasta 100 tarjetas), `POST /api/invitations/:id/revoke`, `GET /api/invitations/:token/status` (anónima, sin datos personales). Estados: `active`, `used`, `expired`, `revoked`. Generar: planeación; consultar y revocar: planeación y admin.
- **Límites:** `INVITATION_ISSUE_PER_MINUTE` (por usuario, 300) y `INVITATION_PUBLIC_PER_MINUTE` (por IP, 30) → 429 `RATE_LIMITED`. Detrás de nginx se usa `TRUST_PROXY` (por defecto loopback y redes privadas).
- **PDF:** cada reporte de zona lleva un QR vectorial a `/public?zone=<id>` (`PUBLIC_APP_URL` o el primer origen de confianza).
- **Pruebas:** `INVITATIONS_TEST_DISPOSABLE_DB=1 node --test test/family/invitations.e2e.cjs` (base desechable migrada con `npm run auth:migrate`).

## Avisos push del navegador (`src/push/`)
Canal gratuito (Web Push con VAPID, sin SMS ni número de teléfono) además de SMS, WhatsApp y correo. La familia lo activa en «Su vivienda» con el interruptor **Avisarme en este celular**; el navegador solo pide permiso después de ese clic.

- **Llaves:** `npm run push:keys` imprime `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` y `VAPID_SUBJECT`; se copian al `.env` del API (nunca a git). Sin llaves el canal queda **simulado**: se registra un celular de demostración, no sale nada a ningún servicio push y los mensajes terminan `sent_simulated`. Cambiar las llaves invalida los celulares registrados (la familia debe activar los avisos otra vez).
- **Consentimiento (Ley 1581):** activar escribe `family_consent` (canal `push`, espejo al registro `consent_record`); apagar el último celular retira el consentimiento. `push` exige consentimiento explícito de la familia, así que el equipo de campo no lo registra. Al anonimizar un hogar se borran sus suscripciones.
- **Cola:** `PushRoutingProvider` agrega `push` al proveedor existente. Un hogar es elegible si consintió **y** tiene al menos un celular registrado; el destinatario se muestra enmascarado («2 celulares»). Prioridad por nivel de riesgo (crítico = 1, urgencia `high` y la notificación queda en pantalla hasta que la persona reaccione), reintentos con backoff si el servicio push falla (5xx, 429, red) y, si responde 404/410, el celular se elimina y el mensaje falla sin reintentos (`subscription_expired`). El estado de entrega aparece en el tablero de mensajes como cualquier otro canal.
- **Seguridad:** el endpoint de cada suscripción es una URL secreta: solo se aceptan https de los servicios push de Google, Mozilla, Apple y Microsoft (`PUSH_ENDPOINT_HOSTS` agrega otros), no se devuelve ni se escribe en logs, y hay un máximo de 5 celulares por hogar. El service worker solo abre rutas del mismo sitio.
- **Endpoints (rol `family`):** `GET /api/family/push/status`, `POST /api/family/push/subscribe`, `POST /api/family/push/unsubscribe`, `POST /api/family/push/test` (botón «Enviar aviso de prueba», con texto de prueba). En el panel: canal `push` en «Nuevo envío», en el tablero de mensajes y al preparar una alerta (la aprobación encola por la misma cola).
- **iPhone:** Apple solo permite Web Push cuando PrevIA está instalada en la pantalla de inicio (iOS 16.4 o más reciente); la pantalla lo explica paso a paso. La instalación usa `manifest.webmanifest` e íconos de `web/public/icons/` (`node scripts/gen-pwa-icons.mjs` los regenera).
- **Pruebas:** `test/push/` (web-push simulado, cola, 404/410, simulación) en el API y `e2e/flows.spec.ts` en la web.
