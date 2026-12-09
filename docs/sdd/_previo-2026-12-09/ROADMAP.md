# ROADMAP

## Estado
- **Fase actual (cerrada en planificación):** SDD + resolución de PV/SUP con evidencia parcial.
- **Siguiente fase (requiere autorización):** implementación MVP P0.

## Hitos

| Fecha/hora (America/Bogota) | Hito | Salida | Criterio go/no-go |
|---|---|---|---|
| 2026-12-09 (pre) | Cierre SDD | VALIDATION-REGISTER, DECISIONS, DATA-SOURCES, DATA-QUALITY, BACKLOG, IMPLEMENTATION-PLAN | PVs clasificados; ruta crítica definida. |
| 2026-12-09 09:00-10:30 | Arranque hackathon | equipo confirmado, 2 zonas piloto, snapshot descargado | Go si hay extracto autorizado; si no, modo demo local con snapshot previo. |
| 2026-12-09 10:30-13:00 | Datos + ETL | PostGIS cargado, calidad validada | Go si >=95% geometrías válidas en piloto. |
| 2026-12-09 13:00-16:00 | Risk + API | scores por amenaza + endpoints | Go si 10 casos manuales pasan. |
| 2026-12-09 16:00-20:00 | UI + simulación | mapa/ficha/ranking/what-if | Go si flujo mapa->riesgo->simulación funciona. |
| 2026-12-09 20:00-22:00 | Alertas P0 | mock/Twilio test + auditoría | Go si preview/aprobación/estado funciona; real envío solo si autorizado. |
| 2026-12-10 08:00-10:30 | E2E + hardening | script demo, fixes | Go si demo <7 min. |
| 2026-12-10 12:00 | Congelación funcional | release candidate local | No features nuevas. |
| 2026-12-10 13:00-15:00 | Empaque/entrega | demo + docs + comprobante | Entregado antes de 15:00. |

## Ruta crítica
Datos autorizados -> ETL/IDs -> cruces espaciales -> Risk Engine -> API -> UI mapa -> simulación -> alertas -> E2E demo.

## Alcance por prioridad
- **P0:** 2 zonas, 3 amenazas con estado por cobertura, score explicable, simulación, alertas mock/prueba con aprobación.
- **P1:** deck.gl, OR-Tools, exportes.
- **P2:** metodología oficial validada, IA opcional, ingesta programada.
