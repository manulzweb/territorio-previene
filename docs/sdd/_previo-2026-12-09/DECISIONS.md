# DECISIONS

Registro de decisiones técnicas de cierre (SDD). No sustituyen validación institucional.

| ID | Estado | Decisión | Justificación | Impacto | Reversibilidad |
|---|---|---|---|---|---|
| D-001 | DECIDED | DEMO-1 es perfil provisional versionado (`methodId`, pesos, umbrales, transformaciones). | RF-02 exige riesgo explicable aun sin metodología oficial. | Permite P0; etiqueta hipotética obligatoria. | Alta (config). |
| D-002 | DECIDED | Fórmula base DEMO-1: `R = 100 * H * (1 + F + S) / 3` solo cuando H,F,S válidos; si falta dimensión indispensable o H no sustentado => `unknown`. | Evita riesgo positivo artificial por vulnerabilidad sin amenaza/exposición; cumple “no interpretar ausencia como ausencia”. | Puede reducir conteos comparables; se reportan excluidos. | Alta. |
| D-003 | DECIDED | Cálculo independiente por amenaza (`flood_overflow`, `landslide`, `vegetation_fire`) y agregación separada. `all` solo si las 3 evaluaciones están completas; se muestra parcial por amenaza. | Las amenazas tienen evidencia y semántica distinta. | UI debe mostrar cobertura por amenaza. | Media. |
| D-004 | DECIDED | Unidad de análisis Risk Engine: construcción (catastro 310). | Seleccionable en mapa y más cercana a “inmueble físico”; evita duplicar por predio. | Requiere reglas de agregación UC/predio. | Media (requiere migración de vistas). |
| D-005 | DECIDED | Contexto social DANE solo a nivel manzana censal (`COD_DANE_A`), año 2018, con denominador/universo. | Evita inferencia individual/ecológica. | S puede quedar desconocido. | Alta. |
| D-006 | DECIDED | Ingesta automática city-wide por lotes con manifiesto, bbox/paginación, hash y snapshot inmutable. | Cobertura total sin cargar en memoria; reproducible. | Más trabajo ETL inicial. | Media. |
| D-007 | DECIDED | No redistribuir datasets restringidos; incluir scripts de descarga/normalización y manifiestos. | Cumple licencias inciertas. | Demo depende de obtener extracto autorizado. | Alta. |
| D-008 | DECIDED | Taxonomía de evidencia de amenaza: `structural`, `susceptibility`, `observed_event`, `forecast`. FIRMS=observed thermal anomaly. | Evita confundir detección con amenaza/confirmación. | Incendio puede quedar proxy/indeterminado. | Alta. |
| D-009 | DECIDED | Intervention Engine configurable por ficha: medida, amenaza, elegibilidad, costo, efecto, unidad afectada, incertidumbre, evidencia. | RF-03/EST-02 y sensibilidad. | Sin costos oficiales, escenarios hipotéticos. | Alta. |
| D-010 | DECIDED | Comunicar/vigilar no modifican H/F/S físico; solo registran cobertura/preparación. | Evita reducción arbitraria. | Beneficio de esas medidas es operativo, no físico. | Alta. |
| D-011 | DECIDED | Optimización P0: ranking multicriterio transparente + selección factible greedy explicable. P1: OR-Tools CP-SAT con comparación contra enumeración pequeña. | Datos de costos/eficacia pueden faltar en hackathon. | No garantiza óptimo global en P0. | Media. |
| D-012 | DECIDED | SMS/WhatsApp P0 con `NotificationProvider` adapters: `TwilioSmsProvider`, `TwilioWhatsAppProvider`, `MockNotificationProvider`. | Desacopla proveedor y habilita demo. | Requiere pruebas de capacidad real por canal. | Alta. |
| D-013 | DECIDED | Ningún envío real sin destinatario autorizado + aprobación humana + modo permitido; simulados etiquetados `simulated`. | Seguridad/legal/ética. | Puede limitar demo en vivo. | Baja (por política). |
| D-014 | DECIDED | Stack definitivo propuesto: React+TS+Vite, MapLibre GL JS, deck.gl (solo cuando aporte), Tailwind+shadcn/ui, Motion/GSAP puntual, PostgreSQL+PostGIS, FastAPI, Twilio, Docker Compose. | Coherente con artefactos existentes y equipo Python/TS. | NestJS queda alternativa no seleccionada. | Media. |
| D-015 | DECIDED | Personalización cartográfica es P0: estilo propio, capas/leyenda/filtros/selección coherentes; no mapa base genérico incrustado sin identidad. | Diferenciador estratégico. | Requiere disciplina UX/perf. | Media. |

## Decisiones pendientes de aprobación humana
- Aceptar DEMO-1 para demo/pitch.
- Autorizar extracto de datos y redistribución de derivados.
- Autorizar lista de prueba y textos de mensajería.
- Elegir 2 zonas piloto finales.
