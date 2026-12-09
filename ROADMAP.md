# ROADMAP

Actualizado el 2026-12-09 con el reto oficial. Agenda oficial sugerida: día 1 mañana datos y limpieza; día 1 tarde modelo, primer mapa y **mentoría 1** (validar el modelo); día 2 mañana plan, metas, indicadores y bonus, y **mentoría 2** (calidad del plan y viabilidad); día 2 mediodía cierre y entrega; día 2 tarde pitch (5 min + 5 de preguntas). Las fechas y horas reales de entrega las confirma la organización.

## Estado
- **Cerrado en planificación:** SDD alineado con el reto oficial (PV resueltas o no bloqueantes, ver `VALIDATION-REGISTER.md`).
- **Siguiente fase (requiere autorización):** implementación P0, empezando por el Data Quality Pipeline (T02).

## Hitos
| Momento | Hito | Criterio go/no-go |
|---|---|---|
| Día 1 mañana | Data Quality Pipeline y carga del sample | 915→910 con las correcciones documentadas. |
| Día 1 tarde | Risk Engine OFICIAL-1 + primer mapa; llevar el modelo a la mentoría 1 | Puntajes explicables y distribución razonable de niveles. |
| Día 2 mañana | Plan por zona, simulación, indicadores; mentoría 2 | Meta de reducción calculada. Al menos un bonus funcionando. |
| Día 2 mediodía | Congelación y entrega | Repositorio, `resultados_riesgo.csv`, plan, documento de integración. |
| Día 2 tarde | Pitch con demo en vivo | Demo de 5 minutos ensayada. |

## Ruta crítica
Data Quality → Risk Engine → mapa → priorización → Intervention Engine → simulación antes/después → indicadores de población vulnerable.

## Alcance por prioridad
- **P0:** lo anterior más dos roles y documento de integración.
- **P1:** interfaz pulida, alertas WhatsApp/SMS (simuladas + Twilio de prueba), alerta por lluvia, ficha familiar, costeo.
- **P2:** optimización avanzada, IA. (Capa 2 eliminada, D-027.)
