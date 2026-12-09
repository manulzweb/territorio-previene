# Estrategia propuesta de despliegue

**Objetivo del demo.** Repetir el mismo recorrido desde un portátil con el recorte autorizado, assets de mapa, estilo, tipografía y aplicación precargados. La ruta para callbacks de un proveedor externo requiere conectividad y una URL HTTPS autorizada. Este documento describe el futuro ensayo.

| Entorno | Datos y operación | Criterio para avanzar |
|---|---|---|
| Desarrollo | Geometrías mínimas para QA y snapshots versionados. Adaptador de mensajería simulado, sin credenciales externas. | Identificador de build, metodología y snapshot disponibles. |
| Ensayo local | Compose con web estática, API, proceso worker y PostgreSQL/PostGIS. Cargar recorte con manifiesto de calidad y atribución. Contactos voluntarios de prueba aislados. | Restaurar desde cero, abrir mapa sin CDN, repetir comparación y verificar bloqueo ante un destinatario fuera de lista. |
| Demo | Misma revisión ensayada. Operador y aprobador con permisos definidos. Adaptador de proveedor solo si el canal está habilitado para las pruebas. | Inspeccionar señales de servicio, vigencia de la aprobación, recepción por canal y anonimización de evidencias. |

**Promoción.** Fijar versiones y digests durante implementación, guardar checksum del snapshot y hash del estilo junto al identificador del modelo. Construir una vez y probar la misma revisión sobre el equipo objetivo. Mantener par anterior compatible de aplicación y snapshot, copia cifrada de estado restringido y copia independiente de assets públicos. Comprobar almacenamiento, memoria, WebGL, zona horaria y espacio antes del congelamiento. El front solo recibe configuración pública. El worker y la base no requieren exposición directa.

**Observabilidad.** Liveness para procesos, readiness para esquema y versión de datos. Medir edad de la última carga, duración de superposición, latencia del detalle, entregas por estado, intentos ambiguos y tiempo pendiente en cola. Correlacionar solicitud, aprobación, entrega y callback con identificadores opacos. Eliminar números, contenidos, tokens y geometrías privadas de logs.

**Ensayo de fallo.** Desconectar internet para mapa y plan, reiniciar el worker entre creación e intento, repetir callback y revertir a la revisión anterior con la cola detenida. Antes de reanudar, reconciliar con el ledger vigente de entregas y consentimientos. Restaurar una copia histórica del ledger podría repetir mensajes. Ante estado incierto suspender despacho y exigir revisión humana.

**Pruebas externas.** Verificar reglas de Colombia y capacidad del remitente SMS. Las credenciales de prueba del proveedor simulan operaciones y no prueban recepción física. Para WhatsApp comprobar afiliación al sandbox, ventana de conversación y plantillas disponibles. Los callbacks deben validar firma sobre la URL pública real. Si no hay URL autorizada, consultar estado por ID cuando el proveedor lo permita. Con red caída presentar el último ensayo documentado o una simulación rotulada, con alcance visible por canal. Un estado aceptado no acredita entrega. [SMS en Colombia](https://www.twilio.com/en-us/guidelines/co/sms) · [Sandbox WhatsApp](https://www.twilio.com/docs/whatsapp/sandbox) · [Credenciales de prueba](https://www.twilio.com/docs/iam/test-credentials) · [Estados](https://www.twilio.com/docs/messaging/guides/track-outbound-message-status) · [Firma](https://www.twilio.com/docs/usage/security#validating-requests)

**Salida del evento.** Parar workers y revocar las credenciales del piloto. Eliminar números de prueba conforme al plazo acordado. Una evaluación posterior determinará alojamiento institucional, uso autorizado de datos, respaldo probado, operación de guardia, objetivos de recuperación y aprobación para comunicaciones reales.
