# Registro de decisiones de arquitectura

Actualizado el 2026-12-09 con el reto oficial. Las decisiones de producto están en `DECISIONS.md` (D-0xx). Aquí quedan las de arquitectura.

| ID | Estado | Decisión | Justificación | Revisión |
|---|---|---|---|---|
| ADR-01 | Vigente | Frontend React + TypeScript (solo React) con mapa MapLibre y estado de selección por ID compartido entre mapa y lista. | Selección sincronizada; sin token de mapa. | Si el rendimiento del mapa con 910 inmuebles no basta. |
| ADR-02 | Vigente | Mapa con MapLibre y GeoJSON en WGS84, estilo propio. | El sample cabe sin teselas. | Con más de ~10.000 inmuebles pasar a teselas. |
| ADR-03 | **Reemplaza** | **NestJS (TypeScript)** para todo el core de negocio; **Python solo para la limpieza**; **PostgreSQL** (PostGIS opcional). Ingesta: React → NestJS → pipeline Python → Postgres (D-026, D-028). | Decisión de Susie; encaja con Better Auth; Python es mejor para limpiar datos. | Si el servicio Python añade fricción, mover el pipeline a un proceso invocado por NestJS. |
| ADR-04 | **Reemplaza** | Datos por **ediciones** (borrador → en revisión → publicada o rechazada). Solo la publicada alimenta el sistema. Publicar reemplaza la vigente y conserva la anterior para restaurar (D-031). | Calidad de datos visible y reversible. | — |
| ADR-05 | **Reemplaza** | Riesgo con fórmula ponderada explicable OFICIAL-1 (`A × (w1·VF + w2·VS) × E`, reescalada a 0–100); sin ML (D-016). | Lo permite el reto; no hay verdad terreno. | Con datos reales y etiquetas, evaluar ML. |
| ADR-06 | Vigente (P2) | Plan determinista con reglas y coeficientes declarados; OR-Tools solo en P2. | El reto no pide optimización. | — |
| ADR-07 | Simplificado (P1) | Notificaciones con aprobación humana y registro de envíos (outbox simple en Postgres) detrás de `NotificationProvider`. | Bonus; evita complejidad en P0. | Añadir cola si el volumen crece. |
| ADR-08 | **Reemplaza** | `SimulationProvider` por defecto y `TwilioProvider` (SMS/WhatsApp) con números de prueba y consentimiento (D-021, D-025). | Reto: notificaciones reales con números de prueba o simuladas. | — |
| ADR-09 | Vigente | Plantillas deterministas; IA solo P2 y sin alterar cifras. | Evita alucinaciones. | — |
| ADR-10 | **Reemplaza** | Docker Compose; servidor propio (posible Oracle Cloud). | Reproducible en local y en nube. | — |
| ADR-11 | Nuevo | **Better Auth** para sesión y usuarios, con RBAC de 5 roles (`admin`, `planificador`, `campo`, `familia`, `publico`) verificado en servidor con guards de NestJS (D-029). | Pedido de Susie. | — |
| ADR-12 | Nuevo | **Solo soft delete** en todas las tablas (`deleted_at`, actor); usuarios se desactivan; anonimización ante supresión (D-030). | Auditoría y Ley 1581. | — |
| ADR-13 | Nuevo | `APP_MODE = simulation | production` con banner visible; cambia confirmaciones y proveedor de notificaciones (D-031). | Separar demo de operación real. | — |
| ADR-14 | Nuevo | **Vista 3D del territorio**: MapLibre (vía react-map-gl) sigue siendo el mapa base y la cámara; una **capa personalizada de Babylon.js** dibuja una columna por inmueble (altura = puntaje, color = nivel, ancho = personas) con instancias ligeras (910 inmuebles = una llamada de dibujo); las zonas son terrazas `fill-extrusion` nativas de MapLibre. Se descartó traer mapcn (envoltorio shadcn/Tailwind sobre MapLibre) porque el proyecto usa Ant Design y ya tiene `react-map-gl`; la capa es independiente de ese envoltorio. Babylon comparte el contexto WebGL y el búfer de profundidad, sin UBO. Mapa plano 2D como alternativa en equipos débiles, móviles o sin WebGL2 (D-0xx pendiente de Susie). | Diferenciador visual sin perder el mapa geográfico ni la selección por ID; carga diferida (el paquete 3D solo se baja al usar la vista). | Si MapLibre cambia la interfaz de capas personalizadas o hace falta terreno real (usar DEM propio por la CSP). |
