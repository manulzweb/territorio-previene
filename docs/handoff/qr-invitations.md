# Traspaso: códigos QR e invitaciones

Estado al 10 de diciembre de 2026. Código en inglés, textos de pantalla en español.

## Qué está hecho (PR #24 y este ajuste de marca)
- **Invitación familiar por QR.** Planeación genera el código de cada hogar en `/planner/invitations` ("Códigos QR"), imprime la tarjeta o un lote de hasta 100 por zona, ve el estado (vigente, usada, vencida, revocada) y revoca o regenera. Admin consulta y revoca.
- **Seguridad.** El QR solo contiene una URL con un token de un solo uso en el fragmento (`#invitation=`), sin datos personales. En la base solo queda su hash SHA-256; nunca se escribe en la auditoría. Vence a las 168 h. Límites por usuario y por IP (429 `RATE_LIMITED`). Detalle en `api/README.md`.
- **Landing familiar** `/family/invitation`: valida el código (`GET /api/invitations/:token/status`), quita el token de la dirección, muestra el barrio y el vencimiento y exige la autorización de la Ley 1581 antes de crear la cuenta.
- **Campo.** `/field/scan` escanea la etiqueta QR de un inmueble con la cámara (BarcodeDetector o jsQR) o con el código escrito, y abre `/field?property=INM-…`. El destino sobrevive al inicio de sesión. Las etiquetas se imprimen desde la pestaña "Etiquetas de inmuebles".
- **Reportes PDF.** Cada zona lleva un QR vectorial a `/public?zone=<id>` (base: `PUBLIC_APP_URL` o el primer origen de confianza).
- **Marca Arroyo.** Tarjetas, etiquetas, estados y visor del escáner usan los tokens `--civic-*` de `docs/design/BRAND.md`.
- **Pruebas.** API: `api/test/family/invitations.e2e.cjs` (base desechable, `INVITATIONS_TEST_DISPOSABLE_DB=1`) y unitarias. Web: `web/src/features/qr/*.test.ts` y seis casos en `web/e2e/flows.spec.ts` ("QR codes and invitations").

## Pendiente
1. **Probar la cámara en un celular real** (Android y iPhone, con HTTPS). En CI solo se prueba el decodificador y el código manual. Requiere HTTPS: en HTTP el navegador no da acceso a la cámara y la pantalla ofrece el código manual.
2. **Prueba de impresión real** de tarjetas (2 por fila, A4) y etiquetas (4 por fila): confirmar que el QR se lee impreso a tamaño final.
3. `api/test/bonus/bonus.e2e.cjs` falla desde antes (espera 400 para el canal `email`, que ya se acepta). Es de otra tarea.

## Próximos pasos sugeridos
- Enviar la invitación también por SMS/WhatsApp/correo usando la cola de mensajes (con el consentimiento de la Ley 1581), usando `POST /households/:id/invitation` y no solo la tarjeta impresa.
- Limitar el escáner de campo a las zonas asignadas con un mensaje propio (hoy responde "no está entre sus visitas pendientes").
- Sustituir el límite en memoria (`api/src/security/rate-limit.ts`) por Redis si la API corre en más de una instancia.
