# Barranquilla Previene — SDD y planificación

Diseño y planificación (Spec-Driven Development) para una herramienta web de análisis de riesgo territorial en Barranquilla, Colombia, preparada para el reto **Tether Caribe Hack 2026 / Barranquilla Previene** (9–10 de diciembre de 2026).

**Estado del encargo:** SDD y planificación únicamente. No hay implementación de producto en este repositorio. `backend/` y `frontend/` no contienen código de aplicación; `backend/.env` es un archivo local privado y no forma parte de la documentación.

## Problema y alcance

La solución planificada debe responder:

- ¿Qué zonas se deben intervenir primero?
- ¿Con qué medidas (mitigar, reubicar, vigilar, comunicar)?
- ¿Por qué deben priorizarse?
- ¿Cuántos inmuebles críticos bajarían de nivel si se ejecuta el plan?

Amenazas oficiales del reto (RF-01 a RF-03): **inundación por desbordamiento**, **deslizamiento** e **incendio de cobertura vegetal**. La comunicación geográfica por SMS/WhatsApp es un diferenciador estratégico P0 del producto, sujeta a autorización humana y pruebas controladas.

## Arquitectura propuesta (resumen)

- **Frontend:** SPA React + TypeScript + Vite. Mapa vectorial con MapLibre GL JS (instancia persistente), estado compartido mapa/lista, paneles contextuales accesibles. Capa GPU (deck.gl) y animación avanzada solo si el presupuesto de rendimiento lo justifica.
- **Backend:** Monolito modular FastAPI (Python) para consulta, riesgo, escenarios y campañas. Cálculo determinista y versionado; sin dependencia de LLM para el flujo principal.
- **Datos:** PostgreSQL + PostGIS como edición analítica versionada (snapshot/manifest). Ingesta por lotes fuera del camino interactivo; publicación atómica de ediciones aceptadas.
- **Geoespacial:** Cruces y áreas en CRS métrico (EPSG:9377), salida GeoJSON en WGS84 (EPSG:4326), IDs estables, reglas de borde/ambigüedad documentadas.
- **Notificaciones:** Aprobación humana + outbox transaccional + worker con adaptador SMS/WhatsApp (Twilio candidato), idempotencia, conciliación y modo de prueba/simulado claramente rotulado.
- **Despliegue de demo:** Docker Compose local con snapshot y assets precargados; operación offline para mapa/plan cuando sea posible.

Detalle: [`docs/sdd/06-architecture.md`](docs/sdd/06-architecture.md), [`docs/adr/README.md`](docs/adr/README.md), [`docs/diagrams/README.md`](docs/diagrams/README.md).

## Navegación documental

| Ruta | Contenido |
|---|---|
| [`AGENTS.md`](AGENTS.md) | Instrucciones operativas para futuros agentes. |
| [`BACKLOG.md`](BACKLOG.md) | Backlog priorizado P0/P1/P2 con dependencias. |
| [`ROADMAP.md`](ROADMAP.md) | Fases y entregables. |
| [`docs/sdd/00-constitution.md`](docs/sdd/00-constitution.md) | Constitución y principios. |
| [`docs/sdd/01-product-vision.md`](docs/sdd/01-product-vision.md) … [`23-traceability-matrix.md`](docs/sdd/23-traceability-matrix.md) | SDD completo: visión, research, requisitos, especificación, NFR, arquitectura, datos, motores GIS/riesgo/optimización/notificaciones, IA, UX, seguridad, pruebas, despliegue, MVP, plan, tareas, ejecución, pitch, supuestos y trazabilidad. |
| [`docs/research/`](docs/research/) | Fuentes oficiales, verificación API, calidad de datos, comparación tecnológica y riesgos técnicos. |
| [`docs/adr/README.md`](docs/adr/README.md) | Decisiones arquitectónicas propuestas (ADR-01 a ADR-10). |
| [`docs/diagrams/README.md`](docs/diagrams/README.md) | Diagramas Mermaid. |
| [`docs/contracts/`](docs/contracts/) | Contratos preliminares: OpenAPI, GeoJSON, motor de riesgo/escenarios, notificaciones. |

## Reglas de trabajo

- No implementar producto sin un encargo posterior.
- No exponer secretos, contactos ni PII en docs/capturas/logs.
- Distinguir requisito oficial, requisito estratégico, supuesto, decisión técnica y pendiente de validación.
- Toda fuente de datos debe tener evidencia de verificación; no inventar datos reales.

Ver [`docs/sdd/00-constitution.md`](docs/sdd/00-constitution.md) y [`docs/sdd/22-assumptions-and-open-questions.md`](docs/sdd/22-assumptions-and-open-questions.md).
