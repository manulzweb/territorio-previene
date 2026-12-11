# Handoff: Web Push (avisos push del navegador)

Estado: **terminado** (PR de cierre sobre `develop`; el trabajo parcial entró antes con #28).
Última actualización: 2026-12-10, tarde (Bogotá).

## Qué hace
- Canal `push` gratuito (Web Push con VAPID) junto a SMS, WhatsApp y correo.
- La familia lo activa en «Su vivienda» → **Avisarme en este celular**. El navegador pide permiso solo después del clic. Hay botón «Enviar aviso de prueba» y, en iPhone sin instalar, pasos para agregar PrevIA a la pantalla de inicio (iOS 16.4+).
- «Su vivienda» es instalable (PWA): `web/public/manifest.webmanifest`, íconos en `web/public/icons/` (`node web/scripts/gen-pwa-icons.mjs` los regenera) y `web/public/sw.js` (muestra el aviso, abre solo rutas del mismo sitio, crítico queda en pantalla).
- Cola de mensajes: `PushRoutingProvider` (`api/src/push/push.provider.ts`) agrega `push` al proveedor existente. Prioridad por riesgo (crítico = urgencia alta), reintentos con backoff en fallos transitorios, 404/410 elimina el celular y falla sin reintentos, estado en el tablero de mensajes. Un hogar es elegible solo con consentimiento **y** al menos un celular registrado (destinatario enmascarado «2 celulares»).
- Panel: «Nuevo envío», tablero de mensajes y el asistente de **Alertas** ofrecen el canal push (aprobar una alerta push encola por la misma cola).
- Sin llaves VAPID todo es simulación (celular de demostración, mensajes `sent_simulated`, el botón de prueba muestra el aviso en pantalla).

## Archivos clave
API: `api/src/push/*`, `api/sql/012_web_push.sql`, `013_notification_push.sql`, `api/scripts/generate-vapid-keys.ts` (`npm run push:keys`), `api/src/notifications/notifications.service.ts`, `api/src/messaging/{audience,pg-message.store,messages.service}.ts`.
Web: `web/src/features/family/push/PushSection.tsx`, `web/src/lib/push/browser.ts`, `web/src/features/communications/CommunicationsPage.tsx`.
Contrato: `docs/contracts/openapi.yaml` (`/family/push/*`).

## Variables de entorno
`VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (`mailto:` o `https:`), opcional `PUSH_ENDPOINT_HOSTS`. Nunca en git. Generar: `cd api && npm run push:keys`. Cambiar las llaves invalida los celulares ya registrados.

## Cómo probar
- API: `cd api && npm ci && npm run build && npx vitest run` (`test/push/*`: web-push simulado, cola, 404/410, simulación). 
- Web: `cd web && pnpm test` y `pnpm build && pnpm exec playwright test --trace off` (e2e: activar, probar y apagar; manifest/íconos/service worker servidos).
- Postgres real: se aplicaron las migraciones 001–013 en un Postgres 16 desechable y se ejercitó `PgPushStore` (suscribir, consentimiento en `family_consent` y `consent_record`, 410 retira consentimiento, tope de 5 celulares).
- Manual con llaves reales: generar llaves, ponerlas en `api/.env`, abrir «Su vivienda» en Chrome/Android por HTTPS (o `localhost`), activar el interruptor y pulsar «Enviar aviso de prueba».

## Pendiente / límites conocidos
- No se probó contra un servicio push real (Google/Mozilla/Apple): requiere llaves VAPID y un dominio HTTPS. Probar en un celular antes de la demo.
- iPhone: solo funciona con PrevIA instalada en la pantalla de inicio (limitación de Apple).
- El service worker no guarda caché: la app no funciona sin conexión.
- El audit log no registra suscripciones individuales (solo consentimiento vía `consent_record`).
