# Supuestos y decisiones por validar

> Actualizado el 2026-12-09 con el reto oficial. Detalle en `VALIDATION-REGISTER.md`.

| ID | Estado | Resolución o pendiente | Si no se resuelve |
|---|---|---|---|
| PV-01 | RESUELTO | Fórmula ponderada explicable basada en la oficial (perfil OFICIAL-1); pesos propios documentados. | — |
| PV-02 | NO BLOQUEA | El sample trae 14 zonas con inmuebles, hogares y eventos. Solo Capa 2. | — |
| PV-03 | SOLO DATOS EXTERNOS | Sin Capa 2, solo aplica si se agrega un dato externo: verificar licencia y citarlo. | No usarlo. |
| PV-04 | NO BLOQUEA | El sample tiene las tres amenazas. Datos reales = ampliación. | — |
| PV-05 | RESUELTO | Reglas justificadas + estimación del efecto; sin ingeniería ni presupuestos detallados. | — |
| PV-06 | RESUELTO | Real con números de prueba o simulado; hogares solo con `acepta_notificaciones = True`. | Solo simulado. |
| PV-07 | NO BLOQUEA | Composición social y SISBÉN en `hogares.csv`. DANE = integración futura. | — |
| SUP-01 | INTERNO | Disponibilidad del equipo. | Solo P0. |
| SUP-02 | RESUELTO | Unidad `id_inmueble`. | — |

## Pendientes abiertos (nuevos)
| ID | Pregunta | Quién decide | Si no se resuelve |
|---|---|---|---|
| Q-01 | Pesos w1/w2 y cortes de nivel finales de OFICIAL-1. | Equipo, con calibración sobre el sample y la mentoría 1 del evento. | Valores iniciales del documento 09. |
| Q-02 | RESUELTO: Twilio con número de prueba de Susie, SMS y WhatsApp, con registro y consentimiento solo de personas del equipo (D-025). | — | — |
| Q-03 | RESUELTO: la Capa 2 se eliminó (D-027). | — | — |
| Q-04 | RESUELTO: PostgreSQL (PostGIS opcional), NestJS + Python solo para limpieza (D-026). | — | — |
