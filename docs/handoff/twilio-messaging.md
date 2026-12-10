# Traspaso: celular de la familia y mensajes reales (PR 27)

Rama: `claude/project-thread-30817z` → `develop`. PR: https://github.com/manulzweb/territorio-previene/pull/27
Todo el trabajo está commiteado y subido. Las llaves reales **no** están en el repo.

## Qué está hecho
- **Celular de la familia** (`/family`, componente `web/src/features/family/PhoneSection.tsx`): número +57 celular, código de 6 números por SMS o WhatsApp, vence a 10 min, 5 intentos, 1 código/min y 5/hora por hogar y por número. API: `GET/DELETE /api/family/phone`, `POST /api/family/phone/request-code`, `POST /api/family/phone/confirm` (`api/src/phones/`).
- **Privacidad:** número cifrado AES-256-GCM (`family_phone`, migración `api/sql/011_family_phone.sql`); solo sale enmascarado (`+57 *** *** 4567`). Anonimizar el hogar lo borra.
- **Envío real por canal** (`api/src/messaging/`): SMS y WhatsApp con Twilio (`twilio.ts`), correo con Twilio Email/SendGrid o Resend (`email-sender.ts`, `EMAIL_PROVIDER`). Solo a celulares verificados con consentimiento por canal. Sin credenciales o fuera de `APP_MODE=production` todo es simulación marcada PRUEBA y el código se muestra en pantalla.
- **Estado de entrega:** `POST /api/webhooks/twilio/status` firmado (`X-Twilio-Signature`); `originGuard` solo exime ese webhook.
- **Errores legibles:** `describeProviderError` (cuenta de prueba, número no verificado, permisos geográficos, límites diarios). El tablero de mensajes muestra `failureReasons`, el modo por canal y los entregados.
- **Textos:** se quitó «ficha» de la página de la familia, el menú, el login, la invitación y el correo.
- Documentación: `api/.env.example`, `docker-compose.yml`, `api/README.md` (secciones «Mensajes reales» y «Demo con una cuenta de prueba de Twilio»).

## Qué falta (lo debe hacer una persona)
1. Cuenta de Twilio y llaves; para producción, subir la cuenta de pago.
2. SMS: número o Messaging Service con cobertura a Colombia; habilitar Colombia en Geo permissions.
3. WhatsApp: demo con sandbox (+14155238886, cada celular envía `join <palabra>`); producción con remitente en Meta y plantilla Utility aprobada (`TWILIO_WHATSAPP_CONTENT_SID`, variables {{1}} zona, {{2}} nivel, {{3}} enlace).
4. Correo: remitente verificado en SendGrid (Single Sender o dominio) o dominio en Resend (SPF/DKIM/DMARC).
5. Cargar variables en Dokploy y aplicar la migración 011 con el despliegue.
6. Probar con credenciales reales: nunca se ejecutó contra Twilio, SendGrid o Resend.

## Variables (ver `api/.env.example`)
`APP_MODE=production`, `PHONE_ENCRYPTION_KEY`, `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_MESSAGING_SERVICE_SID` o `TWILIO_SMS_FROM`, `TWILIO_WHATSAPP_FROM`, `TWILIO_WHATSAPP_CONTENT_SID` (opcional), `TWILIO_VERIFY_SERVICE_SID` (opcional, 40 gratis en prueba), `TWILIO_WEBHOOK_BASE_URL`, `EMAIL_PROVIDER` (`sendgrid`|`resend`), `SENDGRID_API_KEY` o `RESEND_API_KEY`, `EMAIL_FROM`, y para staging `TWILIO_ALLOWED_RECIPIENTS` / `EMAIL_ALLOWED_RECIPIENTS`.
En Twilio, el webhook de estado se envía por mensaje (`StatusCallback`), no hay que configurarlo en consola.

## Cómo probar
- API: `cd api && npm ci && npx vitest run` (242 pruebas; Twilio/SendGrid/Resend con `fetch` simulado).
- Con Postgres real: migrar (`npm run auth:migrate`) una base vacía y `PHONE_PG_URL=<url> npx vitest run test/phones`.
- Web: `cd web && pnpm install && pnpm typecheck && pnpm lint && pnpm format:check && pnpm test`; e2e: `pnpm build` y `pnpm test:e2e` (la prueba de celular está en `e2e/flows.spec.ts`).
- Manual en simulación: entrar como familia, escribir un celular, el código aparece en pantalla.

## Problemas conocidos
- El correo queda en «enviado»: no hay webhook de entrega de SendGrid/Resend.
- Una cuenta de prueba de Twilio solo envía a números verificados, con 50 mensajes/día por canal y prefijo de prueba; un número de EE. UU. hacia Colombia puede demorar o ser filtrado.
- Cambiar `PHONE_ENCRYPTION_KEY` deja ilegibles los celulares guardados: las familias deben confirmarlos otra vez.
- Choques posibles con el PR 24 (QR) en `family.service.ts` y `openapi.yaml`; la migración 010 es de ese PR, esta usa 011.

## Otros PR abiertos al escribir esto
17, 22, 23, 24, 25 (ver `gh api repos/manulzweb/territorio-previene/pulls`). 21 y 26 ya están en develop.
