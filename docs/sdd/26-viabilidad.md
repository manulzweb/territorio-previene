# 26 · Viabilidad para una entidad pública

Estimación de planeación en pesos colombianos (COP), a diciembre de 2026. Caso base para un piloto de 12 meses con un territorio, hasta 10.000 inmuebles, 15 funcionarios, unas cinco sesiones simultáneas y una actualización mensual. Los precios y tarifas son supuestos presupuestarios. Se excluyen IVA, adquisición de datos, obras de mitigación, reubicación y contratación de canales de mensajería.

## Implementación inicial

| Actividad | Supuesto | Costo |
|---|---|---:|
| Configurar el servidor, despliegue y restauración de prueba | 24 h × $100.000 | $2.400.000 |
| Homologar fuentes y validar carga, calidad y resultados | 40 h × $90.000 | $3.600.000 |
| Revisar pesos y medidas con gestión del riesgo | 16 h × $120.000 | $1.920.000 |
| Capacitar a funcionarios y preparar el manual de operación | 12 h × $80.000 | $960.000 |
| **Total inicial** | **92 h** | **$8.880.000** |

## Operación mensual

| Concepto | Supuesto | Costo |
|---|---|---:|
| Servidor virtual | 2 vCPU, 4 GB de RAM y 80 GB SSD. PostgreSQL, Redis, API y web comparten un nodo | $120.000 |
| Respaldo externo y alertas de disponibilidad | Una copia diaria y retención de 30 días | $45.000 |
| Soporte técnico, parches y revisión de respaldos | 8 h × $100.000 | $800.000 |
| Carga mensual y revisión del reporte de calidad | 4 h × $90.000 | $360.000 |
| Software y notificaciones simuladas | Componentes de código abierto y envíos simulados durante el piloto | $0 |
| **Total mensual** | **$165.000 de infraestructura y $1.160.000 de operación humana** | **$1.325.000** |

**Primer año estimado: $24.780.000 COP** ($8.880.000 iniciales + 12 × $1.325.000). Con una reserva del 15 %, el presupuesto de referencia sería **$28.497.000 COP**. Si la entidad aporta infraestructura y horas de su personal, cambia el desembolso, pero sigue existiendo ese costo de operación. Como sensibilidad para un eventual canal real, 1.000 envíos al mes a una tarifa supuesta de $200 por envío añadirían $200.000 mensuales. La tarifa real se cotiza por canal y destino.

## Condiciones del piloto

- Un técnico administra despliegues y respaldos. El equipo de datos revisa las ediciones. Los funcionarios siguen el flujo mapa, ficha, plan y simulación.
- Verificar mensualmente la restauración del respaldo y registrar el tiempo de carga, cálculo y consulta. La capacidad de 10.000 inmuebles es un supuesto que se valida con pruebas de carga.
- Un nodo es una opción de bajo costo para el piloto. Revisar la arquitectura si el servicio necesita alta disponibilidad o si la carga afecta de forma sostenida las consultas de los funcionarios.
- Los pesos y la eficacia de las medidas requieren validación técnica local. Consultar la [propuesta de integración institucional](25-documento-integracion.md) para el paso de datos sintéticos a fuentes autorizadas.
