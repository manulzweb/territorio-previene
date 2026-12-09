# Territorio Previene

Herramienta web de planeación de la prevención del riesgo para el reto **Territorio Previene** (Hackatón Territorios Inteligentes, reto *Prevención del Riesgo en el Territorio*). Trabaja sobre el **sample oficial** (910 inmuebles, 1.220 hogares, 4.560 personas, 14 zonas). Todos los datos son sintéticos.

**Fuente de verdad:** el documento oficial del reto. Su resumen y la verificación del sample están en [`docs/sdd/24-reto-oficial-y-sample.md`](docs/sdd/24-reto-oficial-y-sample.md), que prevalece sobre cualquier otro documento.

## Qué responde
- ¿Qué zonas se atienden primero, con qué medida y por qué?
- ¿Cuántos inmuebles críticos (y cuántas personas) bajarían de nivel si se ejecuta el plan?

Amenazas: inundación por desbordamiento, deslizamiento e incendio de cobertura vegetal. Medidas: mitigar, reubicar, vigilar y controlar la ocupación, comunicar.

## Arquitectura (D-026)
- **Frontend:** React (solo React).
- **Core de negocio:** NestJS (TypeScript): API, Risk Engine OFICIAL-1, Intervention Engine, indicadores, roles. Login con **Better Auth**.
- **Limpieza de datos:** Python (pandas/GeoPandas), `api/pipeline/` — Data Quality Pipeline ya implementado.
- **Datos:** PostgreSQL. **Despliegue:** Docker, servidor propio (posible Oracle Cloud).
- **Roles (borrador, `docs/sdd/27-roles-vistas-rbac.md`):** admin (valida datos, dashboard KPIs), planificador, campo, familia y consulta pública (solo agregados).
- **Notificaciones (bonus, P1):** `NotificationProvider` simulado + Twilio SMS/WhatsApp con números de prueba y consentimiento.

## Orden de trabajo (D-022)
P0 Data Quality → Risk Engine → mapa → priorización → Intervention Engine → simulación antes/después → indicadores. P1 interfaz, notificaciones, alerta por lluvia (≥ 1 bonus funcionando). P2 optimización avanzada e IA.

## Navegación
| Ruta | Contenido |
|---|---|
| [`docs/sdd/CHECKLIST.md`](docs/sdd/CHECKLIST.md) | **Progreso de todo lo creado** |
| [`docs/sdd/24-reto-oficial-y-sample.md`](docs/sdd/24-reto-oficial-y-sample.md) | Reto oficial, cifras del sample, criterios del jurado |
| [`docs/sdd/25-documento-integracion.md`](docs/sdd/25-documento-integracion.md) | Entregable 4 (≤ 3 páginas) |
| [`docs/sdd/26-viabilidad.md`](docs/sdd/26-viabilidad.md) | Viabilidad para una entidad pública |
| [`docs/sdd/09-risk-engine.md`](docs/sdd/09-risk-engine.md) | Modelo de riesgo (entregable 2) |
| [`DECISIONS.md`](DECISIONS.md), [`BACKLOG.md`](BACKLOG.md), [`ROADMAP.md`](ROADMAP.md), [`VALIDATION-REGISTER.md`](VALIDATION-REGISTER.md) | Decisiones, tareas, hitos, PV |
| [`docs/sdd/_previo-2026-12-09/`](docs/sdd/_previo-2026-12-09/) | Versiones anteriores al reto oficial |

Los documentos `02`, `DATA-SOURCES.md` y `docs/research/` son **históricos** (exploración de datos reales de Barranquilla, descartada en D-027).

## Reglas de trabajo
- El reto oficial manda. Mantener los IDs RF, EST, DAT, SEG, T y D.
- Sin PII real ni secretos en docs, capturas o logs. No usar teléfonos reales.
- Citar toda fuente externa.
