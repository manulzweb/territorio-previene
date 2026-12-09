# BACKLOG

Backlog ejecutable. Estimación en horas-persona. P0 = obligatorio demo; P1 = mejora segura; P2 = diferido.

## P0 (ruta crítica)
| ID | Pri | Tarea | Dep | Est | Entregable | Aceptación |
|---|---:|---|---|---:|---|---|
| T01 | P0 | Congelar contratos compartidos (IDs, enums, GeoJSON, risk, alerts) | - | 2h | Contratos versionados | Front/back usan mismos campos. |
| T02 | P0 | Seleccionar 2 zonas piloto y descargar extractos autorizados (POT/catastro/DANE) | T01 | 3h | `data/raw/*` + manifiesto | 2 zonas con geometrías y atributos trazables. |
| T03 | P0 | ETL normalización CRS/validación geometría/calidad | T02 | 4h | tablas staging + reporte calidad | Geometrías válidas, checks DATA-QUALITY pasan. |
| T04 | P0 | Modelo PostGIS (construcción, amenaza, manzana, riesgo, escenario, alerta) | T01 | 3h | SQL/schema | Carga snapshot y consulta por zona. |
| T05 | P0 | Cruce espacial construcción↔amenaza↔manzana | T03,T04 | 4h | tabla de factores | Cada construcción tiene H/F/S o unknown con motivo. |
| T06 | P0 | Risk Engine DEMO-1 versionado por amenaza | T05 | 4h | servicio `risk` | Score 0-100, explicación, unknown correcto, determinista. |
| T07 | P0 | Intervention Engine + simulación antes/después | T06 | 3h | servicio `scenario` | Delta críticos y ranking por zona/medida. |
| T08 | P0 | API FastAPI endpoints P0 | T06,T07 | 4h | `/assets`,`/risk`,`/zones`,`/scenarios`,`/alerts` | Respuestas según contratos. |
| T09 | P0 | UI mapa MapLibre + capas + selector amenaza | T01 | 4h | mapa interactivo | Estilo propio, zoom, selección inmueble. |
| T10 | P0 | Panel ficha riesgo + explicación + calidad | T08,T09 | 3h | panel lateral | Muestra H/F/S, fuentes, fecha, estado. |
| T11 | P0 | Panel priorización + simulación | T08,T09 | 3h | comparador | Lista zonas, medida, antes/después. |
| T12 | P0 | Notification module (mock + Twilio adapter interface) | T01 | 4h | providers + audit | Preview, aprobación, estado; mock funcional. |
| T13 | P0 | UI alertas (selección zona, destinatarios prueba, envío) | T08,T12 | 3h | flujo alerta | Estados visible; simulación etiquetada. |
| T14 | P0 | QA E2E + datos demo + script pitch | T10,T11,T13 | 3h | checklist demo | Flujo completo en <7 min. |
| T15 | P0 | Empaquetado Docker Compose + snapshot local | T08,T14 | 2h | entorno reproducible | Levanta local con datos piloto. |

## P1 (solo si P0 estable antes de 10:30 día 2)
| ID | Pri | Tarea | Dep | Est | Aceptación |
|---|---:|---|---|---:|---|
| T16 | P1 | deck.gl layer para densidad/animación ligera | T09 | 3h | Mejora visual sin romper selección. |
| T17 | P1 | OR-Tools CP-SAT para asignación presupuesto | T07 | 4h | Mejor que ranking greedy en caso prueba. |
| T18 | P1 | Exportar reporte PDF/GeoJSON de plan | T11 | 2h | Descarga con atribución/licencia. |

## P2 (post-hackathon)
| ID | Pri | Tarea | Dep | Est | Aceptación |
|---|---:|---|---|---:|---|
| T19 | P2 | Metodología oficial configurable y validada | aprobación | 8h | DEMO-1 reemplazable por perfil oficial. |
| T20 | P2 | IA explicativa opcional (RAG/LLM) con citas | T06 | 8h | No altera score; cita fuentes. |
| T21 | P2 | Ingesta programada y monitoreo freshness | T03 | 6h | Jobs y alertas de desactualización. |
