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

## 2026-12-09 · Correcciones P0 de AUDITORIA-FRONTEND
- **P-01** Indicadores muestra la meta de reducción (críticos y personas que bajan, vulnerables antes/después) sin pulsar «Simular». Contrato: `Indicadores.metaReduccion` (`MetaReduccion`).
- **P-04** Plan: nombre de zona, amenaza, enlace «Ver en el mapa» e inmuebles cubiertos (de `GET /inmuebles?zona=`) con enlace a la ficha en el mapa. Contrato: `PlanZona.nombre_zona`, `tipo_amenaza`.
- **P-02** Bonus «Comunicaciones y alertas (simuladas)»: `/planificador/comunicaciones` (admin en lectura). Alertas por lluvia (lluvia horaria vs umbral de zona), flujo borrador → vista previa PRUEBA → aprobación humana → envío simulado, conteo de hogares con `acepta_notificaciones`. Contrato 0.4.0: `GET /alertas`, `GET/POST /notificaciones`, `POST /notificaciones/{id}/aprobar` con esquemas `AlertaLluvia`, `Notificacion`, `NotificacionNueva`.
- **P-03** Ficha de familia (`/familia`): nivel con etiqueta+icono, qué hacer, consentimiento (`PUT /familia/consentimiento`), impresión (`@media print`, clase `no-print`). Contrato: `FamiliaFicha`.
- **Para backend/Codex:** implementar los endpoints y esquemas nuevos de `openapi.yaml` 0.4.0; las fixtures los simulan (alertas calculadas de `lluvia_horaria_sep2026.csv`; elegibilidad desde `hogares.acepta_notificaciones`). `develop` aún no existe en el remoto: se trabaja en `claude/project-thread-9bz05l`.
- Gates: typecheck, lint, formato, 28 tests unitarios, 8 E2E, build en verde.
