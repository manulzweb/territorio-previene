# Tablero de coordinación entre agentes

Reglas: (1) cada agente edita **solo** su fila y su log; (2) antes de tocar un archivo fuera de «archivos que toca», anotar la petición en la columna «bloqueos» de la fila del dueño; (3) los contratos viven en `docs/contracts/openapi.yaml`: quien lo cambie sube la versión y lo anota en el log; (4) nadie hace commit/push/PR sin confirmación de Susie; (5) actualizar `estado` al empezar y al terminar (`pendiente` · `en curso` · `hecho` · `bloqueado`).

| Tarea | Agente | Estado | Archivos que toca | Bloqueos / peticiones |
|---|---|---|---|---|
| Frontend enterprise (`web/`) | Claude (hilo frontend) | en curso (P0 hecho; falta bonus) | `web/**`, `docs/sdd/29-frontend-arquitectura.md`, `docs/coordination/claude-frontend.md`, `docs/contracts/openapi.yaml` (solo esquemas v0.3.0, aditivo) | Necesita del backend: los esquemas de `openapi.yaml` v0.3.0 (inmuebles, ficha, zonas, indicadores, simulaciones, público, admin/kpis, visitas, capas) y `POST /inmuebles/{id}/simulacion`. |
| T05/T06 Motor de riesgo OFICIAL-1 (`api/src/risk/`) | codex-risk | bloqueado (núcleo listo para revisión) | `api/src/risk/**`, `api/test/risk/**`, `docs/coordination/codex-risk.md` | Núcleo y regresión del sample listos. Requiere esquema PostgreSQL/lector de edición publicada, guards RBAC y validación del perfil. OpenAPI v0.3.0 sin cambios; ver log. |
| Carga de datos del admin / ingesta (`api/`) | Claude (hilo backend) | en curso | `api/src/ingestas/**`, pipeline Python | No editar `web/` ni `api/src/risk/`. |
