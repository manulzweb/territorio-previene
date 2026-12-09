# Continuación SDD — actualización con el reto oficial (2026-12-09)

> **Esta sección prevalece sobre el resto del documento.** El reto oficial y el sample cambian varias decisiones. Detalle: `24-reto-oficial-y-sample.md`, `VALIDATION-REGISTER.md`, `DECISIONS.md` (D-016 a D-024), `BACKLOG.md`.

**Estado final de las PV:** PV-01 resuelto (fórmula ponderada explicable, perfil OFICIAL-1, DEMO-1 retirado); PV-02, PV-04 y PV-07 dejan de bloquear (el sample trae 14 zonas, las tres amenazas y la composición social); PV-03 solo para datos externos; PV-05 y PV-06 resueltos (reglas justificadas, notificaciones reales de prueba o simuladas); SUP-01 interno; SUP-02 resuelto (`id_inmueble`).

**Estrategia:** solo el sample oficial. La Capa 2 (Barranquilla real) se eliminó (D-027). **Stack (D-026):** NestJS + Better Auth + PostgreSQL + React; Python solo para la limpieza de datos.

**Riesgo:** `R = 100 × A × (w1·VF + w2·VS) × E` reescalado a 0–100, explicable, sin ML.

**Prioridad:** P0 Data Quality → Risk Engine → mapa → priorización → Intervention Engine → simulación antes/después → indicadores; P1 interfaz, notificaciones (simuladas + Twilio de prueba), alerta por lluvia; P2 optimización avanzada, IA.

**Bloqueos reales hoy:** ninguno para P0. Quedan decisiones del equipo: pesos y cortes, Twilio real o simulado, incluir o no la Capa 2, PostGIS o GeoPandas.

**Orden de implementación:** T01 contratos → T02 Data Quality Pipeline → T03 carga → T04 Risk Engine → T05 resultados → T06 Intervention Engine → T07 plan por zona → T08 API → T09–T12 UI → T13 QA → T14 documento de integración.

---

## (Cierre anterior, previo al reto oficial; conservado como histórico)

## 1) Estado actualizado PV-01 a PV-07 y SUP-01/SUP-02

| ID | Estado final | Resumen |
|---|---|---|
| PV-01 | DECIDED + CONDITIONAL | DEMO-1 aprobada provisionalmente (hipotética, versionada). Metodología oficial prevalece al llegar. Risk Engine configurable, explicable, por amenaza, con `unknown` por faltantes. |
| PV-02 | PARTIALLY_VERIFIED + CONDITIONAL | Endpoints POT/Catastro/DANE/FIRMS verificados por metadata en 2026-12-09. Falta conteo/joins reales de 2 zonas piloto y muestra de atributos físicos. Cobertura total viable por ingesta por lotes, no por carga manual. |
| PV-03 | PARTIALLY_VERIFIED + BLOCKED (redistribución) | Registro de licencias/atribución creado. No hay autorización explícita para redistribuir algunos datasets; no se incluyen dumps restringidos. |
| PV-04 | CONDITIONAL | 3 amenazas oficiales obligatorias. POT da candidatos para inundación por desbordamiento (77) y remoción/deslizamiento (73). Incendio cobertura vegetal: sin capa local confirmada; FIRMS=observación térmica, no amenaza; IGAC=susceptibilidad. |
| PV-05 | DECIDED | Intervention Engine configurable; medidas mitigar/reubicar/vigilar/comunicar. Costos/eficacia hipotéticos explícitos + sensibilidad si no hay datos. P0 multicriterio; P1 OR-Tools si hay datos. |
| PV-06 | DECIDED + CONDITIONAL | SMS/WhatsApp P0 con adapters (Twilio candidato + Mock). Flujo con aprobación humana y auditoría. Sin envíos reales en planificación; simulados etiquetados. |
| PV-07 | DECIDED | DANE CNPV 2018 manzana 808 como contexto social territorial (año 2018, denominadores). No imputación a hogar individual; `unknown` si no hay join/calidad. |
| SUP-01 | DECIDED | Planes para 1–4 devs, ruta crítica y paralelización por contratos. |
| SUP-02 | DECIDED | Unidad de análisis: construcción (catastro 310). Predio/UC/hogar/manzana relacionados sin duplicar conteos. |

## 2) Evidencias obtenidas (consultas reales 2026-12-09)
- POT MapServer layers: responde; contiene capa 73 `AMENAZA_REMOCION_MASA` (Amena2011/Amena2023, Baja/Media/Alta/Muy Alta/Licuefacción) y 77 `AMENAZA_INUNDACION` (PROFUNDIDA, Amena2023). CRS local barranquillaDMagna metros. `maxRecordCount: 2000`.
- Catastro MapServer: responde; 305 Unidad Construcción, 310 Construcción, 315 Terreno, 320 Manzana; tablas 500 Predio, 505 Características UC, 601-603 relaciones. CRS EPSG:9377, `maxRecordCount: 2000`.
- DANE 808 Manzana Integrada: responde; EPSG:3857, campos clave `COD_DANE_A`, `MPIO_CDPMP`, `TP16_HOG`, `TP27_PERSO`, servicios, educación, estrato; `maxRecordCount: 2000`.
- FIRMS área API: responde; requiere `MAP_KEY`; soporta MODIS/VIIRS/LANDSAT, bbox, day range 1-10, CSV; límite 5000 trans/10 min.

## 3) Decisiones adoptadas
- DEMO-1 provisional, versionada, reemplazable; oficial prevalece.
- `R=100*H*(1+F+S)/3` solo con dimensiones válidas; faltante => `unknown`; sin exposición sustentada no se puntúa como riesgo positivo.
- Unidad: construcción (310). Social: manzana DANE (contextual). IDs técnicos opacos.
- Ingesta city-wide por lotes con snapshot/manifiesto/hash.
- P0 optimización multicriterio transparente; P1 OR-Tools CP-SAT con validación.
- SMS/WhatsApp P0 por adapters + mock; aprobación humana; simulación etiquetada.
- Stack definitivo propuesto: React+TS+Vite, MapLibre GL JS, deck.gl (condicional), Tailwind+shadcn/ui, Motion/GSAP puntual, PostgreSQL+PostGIS, FastAPI, Twilio, Docker.

## 4) Bloqueos reales
- No metodología oficial/umbrales entregados.
- No licencia/permiso explícito para redistribuir algunos datasets.
- No credenciales/contactos autorizados para mensajería real.
- No capa local confirmada de incendio de cobertura vegetal a escala predial.
- No catálogo oficial de costos/eficacia de intervenciones.

## 5) Estrategias de contingencia
- Datos: snapshot autorizado previo; ingesta por zona; demo local si no hay permiso de redistribución.
- Metodología: DEMO-1 etiquetada hipotética; cambio por `method_profile`.
- Incendio: capa proxy (susceptibilidad/vegetación/contexto) marcada “estimación no oficial”; FIRMS solo observación.
- Intervenciones: parámetros hipotéticos + sensibilidad; no reducir riesgo físico por comunicar/vigilar.
- Mensajería: MockNotificationProvider con mismos estados; Twilio solo en test autorizado.
- Equipo reducido: ejecutar ruta crítica P0.

## 6) Stack tecnológico definitivo propuesto
React 18 + TypeScript + Vite + Tailwind CSS + shadcn/ui + MapLibre GL JS + deck.gl (P1/condicional) + Motion/GSAP (puntual) + FastAPI + PostgreSQL/PostGIS + GDAL/GeoPandas/Shapely + Twilio (adapter) + Docker Compose. Sin Redis/Kafka/LLM obligatorio en P0.

## 7) Arquitectura consolidada
- **Ingesta**: conectores ArcGIS/HTTP/archivo → staging → validación QA → PostGIS (`snapshot`).
- **Risk Engine**: perfiles versionados; factores H/F/S por amenaza; explicabilidad y quality flags.
- **Intervention Engine**: fichas de medida; elegibilidad; simulación y delta; optimización pluggable.
- **Geo API**: GeoJSON assets, risk detail, ranking, scenario compare.
- **Notification**: RecipientResolver autorizado + preview + aprobación + dispatcher + provider adapter + audit/status.
- **Frontend**: mapa personalizado (estilo, capas, hover/select, before/after), panel explicable, simulador, consola alertas.

## 8) Backlog ejecutable
Ver `BACKLOG.md` (T01-T15 P0, T16-T18 P1, T19-T21 P2) con dependencias y estimaciones.

## 9) Ruta crítica
T01 contratos → T02 extractos autorizados → T03 ETL/QA → T04 modelo → T05 cruces → T06 risk → T07 simulación → T08 API → T10/T11 UI → T12/T13 alertas → T14 E2E → T15 empaquetado.

## 10) Orden exacto de implementación
1. T01 congelar contratos/IDs/enums.
2. T02 descargar 2 zonas piloto + manifiesto/licencia.
3. T04 crear esquema PostGIS.
4. T03 ETL + validación geometría/atributos.
5. T05 cruces espaciales y tabla factores.
6. T06 Risk Engine DEMO-1 + tests.
7. T07 Intervention/Scenario Engine.
8. T08 API FastAPI.
9. T09 mapa MapLibre base.
10. T10 ficha riesgo.
11. T11 priorización/simulación.
12. T12 notificaciones mock/Twilio adapters.
13. T13 UI alertas.
14. T14 QA E2E + guion demo.
15. T15 Docker Compose + freeze 12:00.

## 11) Archivos documentales modificados
- Creados: `README.md`, `VALIDATION-REGISTER.md`, `DECISIONS.md`, `DATA-SOURCES.md`, `DATA-QUALITY.md`, `IMPLEMENTATION-PLAN.md`.
- Actualizados: `BACKLOG.md`, `ROADMAP.md`, `AGENTS.md`.

## 12) Decisiones que todavía requieren aprobación humana
- Aprobar DEMO-1 como método visible en demo.
- Confirmar 2 zonas piloto y permiso de uso/redistribución de extractos.
- Aprobar textos de alerta y lista de destinatarios de prueba (opt-in).
- Aprobar uso de Twilio real en prueba (si se dispone) o mantener solo mock.
- Confirmar unidad oficial esperada por jurado (construcción/predio) y criterio de “inmueble crítico”.
