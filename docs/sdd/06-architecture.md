# Arquitectura (D-026, D-028)

| Componente | Tecnología | Responsabilidad |
|---|---|---|
| Frontend | React (solo React) | Vista de admin (carga), mapa, lista, ficha, plan, indicadores, vista pública, bonus. |
| Core de negocio | NestJS (TypeScript) | API REST, Risk Engine OFICIAL-1, Intervention Engine, indicadores, roles, notificaciones. |
| Autenticación | Better Auth | Login; rol `admin` para cargar datos, `funcionario`, `publico` anónimo. |
| Limpieza de datos | Python (pandas, GeoPandas) | Data Quality Pipeline (`api/pipeline/`, T02). Entrada CSV/GeoJSON, salida datos limpios + `reporte_calidad.json`. |
| Base de datos | PostgreSQL (PostGIS opcional) | Ediciones de datos, inmuebles limpios, hogares, zonas, resultados, planes, auditoría. |
| Notificaciones | `NotificationProvider` | `SimulationProvider` y `TwilioProvider` (números de prueba). |
| Despliegue | Docker Compose, servidor propio (posible Oracle Cloud) | Todo reproducible en local. |

**Flujo de ingesta.** React (admin) → NestJS recibe archivos y crea una ingesta → llama al pipeline Python (servicio interno o proceso; por confirmar, D-028) → recibe datos limpios y reporte → los persiste en Postgres → publica la edición. El resto de la aplicación solo lee la edición publicada.

**Flujo de consulta.** React → NestJS (rol) → Postgres. El Risk Engine calcula y guarda resultados por edición y `method_id`; la API devuelve explicación, plan e indicadores. La vista pública consume solo endpoints agregados.

**Contratos.** GeoJSON (WGS84) para mapa y API REST documentada con OpenAPI (`docs/contracts/openapi.yaml`, a alinear a este diseño).

**Escala.** Con 910 inmuebles todo cabe en memoria; la arquitectura permite crecer a otro territorio y otras amenazas cambiando la fuente de datos (ver `25-documento-integracion.md`).
