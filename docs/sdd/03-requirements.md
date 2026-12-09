# Registro de requisitos

Origen: **OF** = documento oficial del reto; **EST** = objetivo del equipo. Detalle de cada OF en `24-reto-oficial-y-sample.md`.

| ID | Origen | Requisito | Aceptación |
|---|---|---|---|
| RF-01 | OF | Cargar y limpiar el sample (duplicados, coordenadas invertidas, vacíos, barrios inconsistentes) | Embudo 915→910 con conteos y banderas; reporte descargable. Carga solo por rol admin. |
| RF-02 | OF | Mapa interactivo con polígonos de amenaza, cauces e inmuebles por nivel | 910 inmuebles y 14 zonas visibles; leyenda; selección sincronizada con lista. |
| RF-03 | OF | Puntaje 0–100 y nivel por inmueble (amenaza, V. física, V. social) con modelo explicable | Perfil OFICIAL-1; determinista; archivo `resultados_riesgo.csv` (`id_inmueble, puntaje, nivel, posicion`). |
| RF-04 | OF | Lista priorizada con filtros por localidad, barrio, zona y tipo de amenaza | Filtros combinables. |
| RF-05 | OF | Explicación por inmueble | Variables y aportes que recomponen el puntaje. |
| RF-06 | OF | Plan por zona: medida, inmuebles y personas cubiertos, orden, regla | 14 zonas con las cuatro medidas posibles y regla citada. |
| RF-07 | OF | Indicadores y metas | Inmuebles y personas por nivel; menores de 5, adultos mayores y discapacidad en crítico; críticos (e personas) que bajan de nivel con el plan. |
| RF-08 | OF | Privacidad: ≥ 2 roles; vistas públicas solo agregados; mensajes a hogares solo con `acepta_notificaciones = True` | Roles y permisos según `27-roles-vistas-rbac.md`; pruebas de acceso. |
| RF-09 | EST | Rol `admin` que valida la data (aceptar/rechazar edición) y dashboard de KPIs | Vistas V11–V13 del documento 27. |
| EST-01 | OF bonus (P1) | Notificaciones por SMS/WhatsApp (simuladas o con números de prueba) | `NotificationProvider`; aprobación; etiqueta SIMULADO. **≥ 1 bonus funcionando en la demo.** |
| EST-02 | OF bonus (P1) | Alerta por lluvia, ficha familiar, costeo y mitigar vs. reubicar, detección de construcciones nuevas | Ver BACKLOG T16–T20. |
| EST-03 | EST (P2) | Optimización con presupuesto; IA para explicaciones | No altera el puntaje. |
| ENT-04 | OF | Documento de integración (≤ 3 págs.) | `25-documento-integracion.md`. |
| ENT-05 | OF | Pitch 5 min + 5 min de preguntas con demo en vivo | `21-pitch-strategy.md`. |

Amenazas: inundación por desbordamiento, deslizamiento e incendio de cobertura vegetal. Fuera de alcance: imágenes satelitales/drones, integración real con sistemas institucionales, datos personales o teléfonos reales.
