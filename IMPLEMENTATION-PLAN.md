# IMPLEMENTATION-PLAN

> **Actualización 2026-12-09 (reto oficial).** El orden de implementación vigente está en `BACKLOG.md` y `ROADMAP.md` (empieza por el Data Quality Pipeline sobre el sample; DEMO-1 retirado; mensajería pasa a P1). Prevalece `docs/sdd/24-reto-oficial-y-sample.md`.

Plan ejecutable post-SDD (sin implementar ahora). Horizonte hackathon: 2026-12-09 09:00 a 2026-12-10 15:00 (America/Bogota). Congelación funcional: 2026-12-10 12:00.

## Objetivo P0 (demo end-to-end)
Ingerir datos reales de 2 zonas piloto, calcular riesgo explicable por amenaza, priorizar/recomendar medidas, simular impacto, y ejecutar flujo de alerta SMS/WhatsApp en modo prueba/simulado con aprobación humana.

## Ruta crítica
1. **Datos y licencia mínima** (T01/T02/T03): snapshot piloto autorizado + manifiesto.
2. **Modelo de datos/IDs** (T04): construcción como unidad, claves estables.
3. **ETL + cruces espaciales** (T05/T06): construcciones ↔ amenaza ↔ zona ↔ manzana DANE.
4. **Risk Engine DEMO-1** (T07/T08): score por amenaza, explicabilidad, unknowns.
5. **API contratos** (T09): assets/risk/zones/scenario/alerts.
6. **UI mapa+panel** (T10/T11): selección, ficha, semáforos, filtros.
7. **Intervención + simulación** (T12/T13): medidas, parámetros, delta críticos.
8. **Notificaciones P0** (T14/T15): preview, aprobación, dispatch mock/Twilio test.
9. **Integración E2E + demo** (T16/T17/T18): script demo, contingencia, empaquetado.

## Plan por tamaño de equipo

| Equipo | Organización | Resultado realista |
|---|---|---|
| 1 dev | Secuencial por ruta crítica; mock providers y dataset pequeño precargado. | P0 parcial: mapa+riesgo+simulación local; alertas en mock. |
| 2 devs | A: datos/backend/riesgo. B: frontend/mapa/notif UI. Integración cada 3h. | P0 completo en modo prueba/simulado. |
| 3 devs | A: ETL/PostGIS. B: API/riesgo/simulación. C: React/MapLibre/UX. | P0 completo + hardening básico. |
| 4 devs | A: GIS/ETL. B: riesgo/intervención. C: frontend. D: notificaciones/QA/demo. | P0 sólido + 1 mejora P1 segura. |

## Paralelización (sin conflicto)
- Contratos congelados primero: `openapi.yaml`, `geojson-contracts.md`, `risk-engine-contracts.md`, `notification-contracts.md`.
- A trabaja en `backend/etl` y SQL; B en `backend/domain/api`; C en `frontend/src`; D en `backend/notifications` y QA.
- Regla: nadie cambia contrato sin version bump y nota en `DECISIONS.md`.

## Estrategia de integración
- Día 1 12:00: contrato mock + fixtures JSON/GeoJSON.
- Día 1 16:00: API real con snapshot piloto.
- Día 1 20:00: E2E slice 1 (mapa->riesgo).
- Día 2 10:30: E2E slice 2 (+simulación+alerta mock).
- Día 2 12:00: freeze, solo bugs/demo.

## Contingencia
- Sin datos nuevos: usar snapshot autorizado descargado antes del freeze.
- Sin licencia de redistribución: demo local, no publicar dump.
- Sin Twilio/WhatsApp habilitado: `MockNotificationProvider` con mismos estados.
- Sin capa incendio local: mostrar susceptibilidad/proxy etiquetado “estimación no oficial”.
- Sin costos reales: sliders hipotéticos + sensibilidad.

## Demo (5-7 min)
1. Mapa Barranquilla, 2 zonas piloto, semáforo.
2. Click inmueble: score, componentes H/F/S, fuentes, fecha, calidad.
3. Ranking zonas y medida recomendada.
4. Simular intervención: antes/después y críticos que bajan.
5. Seleccionar zona, destinatarios prueba, preview, aprobar, ver estado entrega (real test o simulado etiquetado).
