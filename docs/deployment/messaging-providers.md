# Configuración de mensajería para staging y producción

Esta guía configura tres proveedores separados. Brevo envía SMS, Meta WhatsApp Business envía WhatsApp y Mailtrap envía correo. Los tokens se cargan en el servidor o en Dokploy. No los pegues en Git, capturas ni tickets.

## 1. Variables de entorno

Copia este bloque en el archivo `.env` del servidor y reemplaza únicamente los valores que obtengas de cada proveedor.

```env
APP_MODE=production
MESSAGE_PROVIDER=

# SMS con Brevo
SMS_PROVIDER=brevo
BREVO_API_KEY=
BREVO_SMS_SENDER=PrevIA
BREVO_ALLOWED_RECIPIENTS=+573001234567

# WhatsApp Business Cloud API de Meta
WHATSAPP_PROVIDER=meta
WHATSAPP_ACCESS_TOKEN=
WHATSAPP_PHONE_NUMBER_ID=
WHATSAPP_BUSINESS_ACCOUNT_ID=
WHATSAPP_API_VERSION=v21.0
WHATSAPP_TEMPLATE_NAME=previa_risk_alert
WHATSAPP_TEMPLATE_LANGUAGE=es
WHATSAPP_OTP_TEMPLATE_NAME=previa_codigo
WHATSAPP_OTP_TEMPLATE_LANGUAGE=es
WHATSAPP_VERIFY_TOKEN=
WHATSAPP_APP_SECRET=
WHATSAPP_ALLOWED_RECIPIENTS=+573001234567

# Correo con Mailtrap Email Sending API
EMAIL_PROVIDER=mailtrap
MAILTRAP_API_TOKEN=
MAILTRAP_FROM=PrevIA <avisos@tu-dominio-verificado.co>
EMAIL_REPLY_TO=
EMAIL_ALLOWED_RECIPIENTS=correo-de-prueba@ejemplo.com
```

En staging conserva `BREVO_ALLOWED_RECIPIENTS`, `WHATSAPP_ALLOWED_RECIPIENTS` y `EMAIL_ALLOWED_RECIPIENTS`. Para producción, elimina esas restricciones solo después de validar consentimiento y remitentes.

## 2. Crear la cuenta y el número de WhatsApp Business en Meta

1. Abre [Meta Business Suite](https://business.facebook.com/) y crea o selecciona el portafolio empresarial.
2. Entra a [WhatsApp Manager](https://business.facebook.com/wa/manage/) y crea una cuenta de WhatsApp Business.
3. Añade el número en **Phone numbers**. Debe poder recibir el código de verificación por SMS o llamada y no estar vinculado a otra cuenta de WhatsApp personal o Business.
4. Copia el número visible y el **Phone Number ID**. La aplicación necesita el segundo valor en `WHATSAPP_PHONE_NUMBER_ID`.
5. En [Meta for Developers](https://developers.facebook.com/apps/) crea una aplicación de tipo **Business** y añade el producto **WhatsApp**.
6. En **WhatsApp > API Setup** usa el token temporal solo para una prueba. Para el servidor crea un usuario del sistema en [Business Settings](https://business.facebook.com/settings/), asígnale la cuenta de WhatsApp y genera un token permanente con los permisos `whatsapp_business_messaging` y `whatsapp_business_management`.
7. Pega ese token en `WHATSAPP_ACCESS_TOKEN`. No lo pongas en este chat.
8. En **WhatsApp > Configuration** configura el webhook público:

```text
https://previa.manulz.dev/api/webhooks/whatsapp
```

   Marca el campo **messages** en *Webhook fields* (los estados de entrega llegan por ahí). La API responde el desafío GET con `WHATSAPP_VERIFY_TOKEN` y valida cada POST con la firma `X-Hub-Signature-256` y `WHATSAPP_APP_SECRET`.
9. Define un valor secreto propio para `WHATSAPP_VERIFY_TOKEN`. Meta lo usará durante la verificación del webhook.
10. Copia el **App Secret** desde **App settings > Basic** y guárdalo como `WHATSAPP_APP_SECRET`.
11. En [WhatsApp Manager > Message templates](https://business.facebook.com/wa/manage/message-templates/) crea y envía a aprobación una plantilla Utility en español. Usa tres variables en este orden: zona, nivel de riesgo y enlace.
12. Cuando la plantilla aparezca como aprobada, copia su nombre exacto en `WHATSAPP_TEMPLATE_NAME` y usa su código de idioma en `WHATSAPP_TEMPLATE_LANGUAGE`, normalmente `es` o `es_CO`.
13. Para el código que confirma el celular de la familia crea otra plantilla de categoría **Authentication** (no Utility) con el botón **Copiar código**. Meta no permite enviar códigos con texto libre ni con plantillas Utility. Cuando esté aprobada, pon su nombre en `WHATSAPP_OTP_TEMPLATE_NAME` y su idioma en `WHATSAPP_OTP_TEMPLATE_LANGUAGE` (si se deja vacío usa `WHATSAPP_TEMPLATE_LANGUAGE`). Mientras no exista, la ficha de la familia ofrece el código solo por mensaje de texto.

Documentación oficial de referencia

- [Cloud API Get Started](https://developers.facebook.com/docs/whatsapp/cloud-api/get-started)
- [Phone numbers](https://developers.facebook.com/docs/whatsapp/cloud-api/get-started/add-a-phone-number)
- [Message templates](https://developers.facebook.com/docs/whatsapp/message-templates)
- [Webhooks](https://developers.facebook.com/docs/whatsapp/cloud-api/webhooks)

El número visible no reemplaza al `Phone Number ID`. Para enviar mensajes hacen falta ambos datos, el token y una plantilla aprobada.

## 3. Crear Brevo para SMS

1. Abre [Brevo](https://app.brevo.com/) y entra a tu cuenta.
2. Ve a [SMTP & API](https://app.brevo.com/settings/keys/api) y selecciona **API Keys**.
3. Crea una API key v3 y cópiala una sola vez en `BREVO_API_KEY`.
4. En [Transactional SMS](https://app.brevo.com/transactional/sms) registra o solicita el nombre del remitente.
5. Usa el remitente aprobado en `BREVO_SMS_SENDER`. Debe cumplir las reglas de remitentes alfanuméricos de Brevo y del país de destino.
6. Para staging, pon los números en formato E.164 en `BREVO_ALLOWED_RECIPIENTS`, separados por comas.

La API usada por PrevIA es [Send a transactional SMS](https://developers.brevo.com/reference/sendtransacsms). El flujo de código de verificación SMS de la familia también usa Brevo cuando `SMS_PROVIDER=brevo`.

## 4. Crear Mailtrap para correo

1. Abre [Mailtrap](https://mailtrap.io/) y selecciona el proyecto de envío.
2. Entra a [Email Sending](https://mailtrap.io/sending/overview) y configura un dominio o remitente verificado.
3. En [API Tokens](https://mailtrap.io/api-tokens) crea un token con permiso de envío.
4. Copia el token en `MAILTRAP_API_TOKEN`.
5. Usa el remitente verificado en `MAILTRAP_FROM`, por ejemplo `PrevIA <avisos@tu-dominio.co>`.
6. Para staging conserva `EMAIL_ALLOWED_RECIPIENTS` con tu correo de prueba.

PrevIA usa la [Mailtrap Email Sending API](https://api-docs.mailtrap.io/docs/mailtrap-api-docs/), no SMTP ni un paquete Node.js. El endpoint es `https://send.api.mailtrap.io/api/send`.

## 5. Levantar Docker Compose

Desde la raíz del repositorio, con el `.env` cargado:

```bash
docker compose config
docker compose up -d --build
docker compose ps
curl https://TU_DOMINIO/api/health
```

En el tablero de mensajes verifica que SMS, WhatsApp y correo muestran el modo esperado. Si falta una variable o un remitente no está aprobado, el canal queda en simulación o aparece como fallido con una razón legible.

## 6. Checklist antes de activar envíos

- La URL pública usa HTTPS.
- El webhook de Meta responde al desafío de verificación.
- La plantilla de WhatsApp está aprobada y sus variables coinciden con zona, nivel y enlace.
- El remitente SMS de Brevo está aprobado.
- El dominio o remitente de Mailtrap está verificado.
- Las listas de destinatarios de staging contienen solo números y correos de prueba.
- El consentimiento del hogar está registrado antes del envío.
- Los tokens solo existen en el gestor de secretos del despliegue.
