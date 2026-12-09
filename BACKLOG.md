# BACKLOG

> Stack (D-026): NestJS + Better Auth + PostgreSQL + React; Python solo para el Data Quality Pipeline. T02 ya está implementado en `api/pipeline/` (Python). T03 pasa a ser la ingesta desde la vista de admin: upload (solo admin) → pipeline Python → Postgres. Añadir T00: esqueleto NestJS + Better Auth + rol admin + Postgres (Docker Compose).

Reescrito el 2026-12-09 con el reto oficial (D-018, D-022). Estimación en horas-persona. P0 = núcleo evaluado sobre el sample; P1 = diferenciadores; P2 = escala. Reemplaza la numeración T01–T21 anterior.

## P0 (ruta crítica)
| ID | Tarea | Dep | Est | Entregable | Aceptación |
|---|---|---|---:|---|---|
| T00 | Esqueleto NestJS + Better Auth + RBAC (doc 27) + Postgres + Docker Compose | - | 4h | Servidor y login | Solo el admin accede a la carga. |
| T01 | Congelar contratos (campos, enums, GeoJSON, resultado de riesgo, plan) | - | 2h | Contratos versionados | Front y back usan los mismos campos. |
| T02 | **Data Quality Pipeline** sobre el sample | T01 | 4h | Módulo + reporte JSON/CSV | 915→910; 5 duplicados, 3 coordenadas, 6 barrios, 37 vacíos tratados; 41 construcciones 2026 marcadas; banderas por registro. |
| T03 | **HECHO (backend)** Ingesta del admin (NestJS → pipeline Python → Postgres): subir, reporte, errores, publicar, rechazar, restaurar, KPIs, auditoría. Falta la vista React | T00,T02 | 4h | Ingesta con reporte | Probado con el sample real: 915→910 y publicar/restaurar. |
| T04 | **Risk Engine OFICIAL-1** + explicación por variable | T03 | 4h | Servicio de riesgo | Puntaje 0–100, nivel, aportes; determinista; recompone el puntaje. |
| T05 | Calibración de pesos y cortes + `resultados_riesgo.csv` | T04 | 2h | Archivo del entregable 2 | `id_inmueble, puntaje, nivel, posicion`; distribución documentada. |
| T06 | **Intervention Engine** (reglas por zona, efecto, meta de reducción) | T04 | 4h | Servicio de planes | Medida, orden, regla; críticos y personas que bajan de nivel. |
| T06b | Endpoint de simulación what-if por inmueble (`POST /inmuebles/{id}/simulacion`): recalcula el puntaje en NestJS con variables o medidas modificadas; el riesgo no se calcula en el navegador | T04 | 3h | Endpoint + contrato | Devuelve puntaje y nivel antes/después y aportes; mismo motor que el plan; no persiste. |
| T07 | Plan por zona exportable (entregable 3) | T06 | 2h | Tabla/vista del plan | 14 zonas con medida, cobertura, orden, justificación y meta. |
| T08 | API (inmuebles, riesgo, zonas, plan, escenarios, indicadores) con 2 roles | T05,T06 | 4h | Endpoints | Rol público solo agregados; funcionario con detalle. |
| T09 | Mapa interactivo: zonas, cauces, inmuebles por nivel | T01 | 4h | Mapa | Colores por nivel, selección y leyenda. |
| T10 | Lista priorizada con filtros + ficha de inmueble con desglose de riesgo y simulador what-if (UX, doc 28) + calidad de datos | T08,T09 | 4h | Paneles | Filtros localidad/barrio/zona/amenaza; explicación y banderas. |
| T11 | Panel de plan, simulación antes/después e indicadores de vulnerables | T08,T09 | 3h | Panel | Menores 5, adultos mayores, discapacidad en crítico; meta visible. |
| T12b | Validación de edición por el admin + dashboard de KPIs (doc 27, V12–V13) | T03,T08 | 4h | Vistas de admin | Aceptar/rechazar con motivo; solo la edición publicada alimenta el sistema. |
| T12 | Vista del Data Quality Pipeline en la UI | T02,T09 | 2h | Vista | El embudo se ve en la demo. |
| T13 | QA E2E + guion de pitch (≤ 5 min) | T10,T11,T12 | 3h | Checklist | Flujo completo sin errores. |
| T14 | Pulir `25-documento-integracion.md` (≤ 3 págs.) y `26-viabilidad.md`; README de ejecución local | T13 | 3h | Entregable 4 y 1 | Borrador ya escrito; exportar y revisar. |

## P1 (con P0 estable; al menos un bonus funcionando)
| ID | Tarea | Dep | Est | Aceptación |
|---|---|---|---:|---|
| T15 | Pulido de interfaz y accesibilidad | T09 | 4h | Fácil de entender para funcionario y ciudadano. |
| T16 | `NotificationProvider`: `SimulationProvider` + `TwilioProvider` (números de prueba) + aprobación + auditoría | T08 | 4h | Solo `acepta_notificaciones=True`; mensajes simulados rotulados. |
| T17 | Alerta por lluvia (umbral por zona + `lluvia_horaria_sep2026.csv`) | T08 | 3h | Zona sobre umbral dispara alerta general. |
| T18 | Ficha imprimible para la familia | T10 | 2h | Nivel, qué hacer, sin datos sensibles. |
| T19 | Costeo del plan y mitigar vs. reubicar (`costos_referencia.csv`) | T06 | 3h | Costos ficticios rotulados. |
| T20 | Detección de construcciones nuevas 2026 en amenaza | T02 | 1h | Lista con visita técnica pendiente. |

## P2 (escala, no bloquea)
| ID | Tarea | Aceptación |
|---|---|---|
| T21 | (eliminada, D-027) | — |
| T22 | OR-Tools para asignación con presupuesto; IA para redactar explicaciones | Mejora medible sin alterar el puntaje. |
