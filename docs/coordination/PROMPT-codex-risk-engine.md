# Prompt para el agente Codex · Motor de riesgo OFICIAL-1

Copia todo lo que sigue en Codex.

---
Eres el agente responsable del **Risk Engine OFICIAL-1** de PrevIA (hackatón Territorios Inteligentes, reto Prevención del Riesgo). Responde y documenta en español.

## Coordinación (obligatorio)
1. Lee `docs/coordination/BOARD.md`. Pon tu fila en `en curso` antes de empezar y en `hecho` al terminar. Tu log: `docs/coordination/codex-risk.md` (qué hiciste, supuestos, preguntas para otros agentes).
2. Solo editas `api/src/risk/**`, `api/test/risk/**` y tu log. **No toques** `web/`, `api/src/ingestas/`, el pipeline Python (`backend-t02`), ni `openapi.yaml` salvo para corregir un esquema que tu implementación incumpla: en ese caso súbele la versión y anótalo en tu log y en la columna «bloqueos» de la fila del frontend.
3. Sin commit, push ni PR sin confirmación de Susie.

## Contexto a leer primero
`docs/sdd/09-risk-engine.md` (perfil OFICIAL-1), `docs/sdd/10-intervention-optimizer.md` (reglas de plan y efecto de medidas), `docs/sdd/24-reto-oficial-y-sample.md`, `docs/sdd/27-roles-vistas-rbac.md`, `docs/contracts/openapi.yaml` (v0.3.0: esquemas `InmuebleCollection`, `InmuebleFicha`, `ResultadoRiesgo`, `PlanZona`, `Indicadores`, `SimulacionPlanResultado`, `SimulacionInmuebleRequest/Resultado`, `PublicoAgregados`), `api/` (NestJS + Better Auth, guards por rol) y los datos limpios que produce `backend-t02` (`inmuebles_limpios.csv`, `hogares_limpios.csv`).

## Qué construir (`api/src/risk/`)
1. **Servicio puro y determinista** `RiskEngine`: `R_bruto = A × (w1·VF + w2·VS) × E`, `Puntaje = min(100, 100·R_bruto/R_ref)` con `R_ref` = percentil 99 del `R_bruto` de la edición; pesos, escalas y cortes en un **perfil versionado** (`method_id = OFICIAL-1`), nunca hardcodeados en la lógica. Niveles provisionales: bajo <20, medio 20–40, alto 40–60, crítico ≥60.
2. **Imputación marcada** (material/estado vacíos → 0,6 y `dato_imputado`), banderas (`dato_imputado`, `construccion_nueva_sin_visita`, `coordenada_corregida`).
3. **Explicación por inmueble**: componentes `A, VF, VS, E`, aporte de cada variable (marginal o Shapley), que **recomponga el puntaje**.
4. **Posición** (1 = mayor prioridad) y archivo `resultados_riesgo.csv` (`id_inmueble, puntaje, nivel, posicion`).
5. **Plan por zona y simulación** (doc 10): medidas mitigar/reubicar/vigilar_controlar/comunicar, índice de prioridad por zona, efecto (A×0.6, VF×0.5, E=0), meta de reducción (críticos y personas que bajan de nivel, vulnerables en crítico antes/después). Coeficientes como supuestos declarados y editables.
6. **What-if de un inmueble** sin persistir: `POST /inmuebles/{id}/simulacion` con `cambios {coef_A, coef_VF, coef_E}`; respuesta `escenario_simulado`.
7. **Endpoints** (NestJS, guards de rol según `x-roles` del contrato): `GET /inmuebles` (filtros localidad, barrio, zona, amenaza, nivel; GeoJSON Point; el rol `campo` solo su zona), `GET /inmuebles/{id}`, `GET /plan`, `POST /simulaciones`, `GET /indicadores`, `GET /resultados.csv`, `GET /publico/agregados` (**sin `id_inmueble` ni datos de hogares; celdas <5 agrupadas**). Los esquemas deben coincidir con el contrato: `pnpm gen:api` del frontend (`web/`) lo valida al generar tipos.
8. El navegador **no** calcula riesgo: todo cálculo oficial vive aquí.

## Pruebas obligatorias (`api/test/risk/`)
Determinismo; 10 inmuebles verificados a mano; monotonía (más cerca del cauce no baja A; peor material no baja VF); el explicador recompone el puntaje; los 5 duplicados no cuentan doble; el rol público no recibe ids ni hogares; el rol campo no ve otras zonas. Referencia de calibración orientativa sobre el sample (no oficial): ≈ 407 bajo / 317 medio / 120 alto / 66 crítico.

## Criterios de aceptación
`npm run build` y pruebas en verde; respuestas validadas contra `openapi.yaml`; log actualizado con supuestos y diferencias frente al SDD; ningún valor mágico fuera del perfil versionado.
