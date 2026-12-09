# Contrato de notificaciones · EST-01

> **Actualización 2026-12-09 (reto oficial).** Bonus P1. Proveedores: `SimulationProvider` y `TwilioProvider` (números de prueba). Mensajes a hogares solo con `acepta_notificaciones = True`. El contrato HTTP vigente es `openapi.yaml`.

| Mensaje o comando | Datos del contrato | Resultado |
|---|---|---|
| DraftAlert | zoneId, snapshotId, hazard, channel, templateId, expiresAt, mode y previousRevisionId en actualizaciones o correcciones | Versión de borrador con previewDigest calculado por servidor, conteos agregados de audiencia y texto de vista previa. Siempre excluye los teléfonos. |
| ApproveAlert | Revisión, digest y clave de idempotencia. Identidad y rol provienen de sesión. | 202 con revisión aprobada y estado de cola. Sin destinos elegibles, expiración o digest viejo: rechazo explicable. El modo simulated registra solo transiciones locales. |
| CancelAlert | Revisión, motivo, clave de idempotencia | Desactivar pendientes y registrar ya presentados, entregados o inciertos. Cancelar una campaña no retrae mensajes recibidos. Para comunicar una cancelación generar nueva revisión y aprobación. |
| DeliveryCallback | MessageSid, MessageStatus, ErrorCode opcional, firma del proveedor y parámetros adicionales recibidos | Tras autenticación, anexar evento, deduplicar y devolver 204. Un SID pendiente de conciliación se retiene temporalmente de forma privada. |

**Eventos de dominio.** AlertDrafted, AlertApproved, AlertCancelled, DispatchRequested, AttemptStarted, ProviderAccepted, DeliveryUpdated y ReconciliationRequired usan el sobre común de [eventos](risk-engine-contracts.md). Carga mínima: alertId, revision, channel y un identificador opaco por despacho. Solo un adaptador privado resuelve teléfono y sender. La aprobación conserva una huella de versión, texto, lista de destinos y caducidad, visible únicamente al servicio autorizado.

**Unicidad y carreras.** Unicidad persistente de (revisión, destino normalizado seudonimizado, canal) y MessageSid cuando existe. Congelar audiencia y escribir outbox junto con aprobación en la misma transacción. Al reservar trabajo registrar token de posesión y estado previo a la llamada externa. Al recuperar un intento abandonado después de su preparación exigir conciliación antes de reintentar. Una suspensión nunca garantiza detener lo que ya se presentó al proveedor.

**Transiciones.** Borrador → aprobado → en cola → intento → presentado → enviado → entregado. Estados laterales: simulado, cancelado, expirado, rechazado, fallido, sin confirmación. Almacenar novedades incluso si falta un estado intermedio. Un acuse antiguo no degrada delivered. Registrar si llega read en canales compatibles sin convertirlo en métrica universal. Auditar discrepancias entre terminales antes de cerrar. La vista resume por modo, revisión, canal y estado. La aceptación HTTP y la recepción por el voluntario se verifican independientemente.
