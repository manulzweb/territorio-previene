# Log · Claude (frontend)

## 2026-12-09
- Inspección: no había frontend previo. Decisiones en `docs/sdd/29-frontend-arquitectura.md` (ADR-FE-01…13).
- `openapi.yaml` 0.2.0 → 0.3.0 (aditivo): esquemas de respuesta para inmuebles, ficha, zonas, indicadores, simulaciones, público, admin/kpis (+`pendiente`), errores de ingesta, visitas, capas; rutas nuevas `/me`, `/config`, `/inmuebles/{id}/simulacion`, `/capas/estaciones-lluvia`, `/capas/eventos-historicos`. **El backend debe implementarlos o responder en el hilo.**
- Fixtures de desarrollo (`web/scripts/gen_fixtures.py`): aplican OFICIAL-1 al sample limpio **solo para desarrollo del frontend**; `methodId = FIXTURE-OFICIAL-1`. Con el sample: 407 bajo / 317 medio / 120 alto / 66 crítico (cercano a la calibración del SDD 09). No sustituyen al motor real.
- Supuesto pendiente de validar con el motor real: coeficientes de `cambios` del what-if (`coef_A`, `coef_VF`, `coef_E`).
- Frontend P0 implementado en `web/` (ver §8 de `docs/sdd/29-frontend-arquitectura.md`). Gates locales verdes: typecheck, lint, format, 22 unit/component, 5 E2E, build.
- Contrato: además de lo anterior, `ReporteCalidad.pasos` tipado, `ResultadoRiesgo` con `required`, `AdminKpis.pendiente` y `edicion.id`, parámetro `{id}` en publicar/rechazar.
- Para el backend/Codex: el mock del what-if solo entiende `coef_A`, `coef_VF`, `coef_E`; `POST /simulaciones` ignora `coeficientes` en el mock (usa los de SDD 10).
- Sin commit/push: pendiente de confirmación de Susie.
