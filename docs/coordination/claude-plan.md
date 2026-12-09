# Log · claude-plan

## 2026-12-09 · T06 Intervention Engine (HECHO contra puerto; integración real pendiente de T04)

**Qué hice** (`api/src/plan/`, pruebas en `api/test/plan/`, datos en `api/data/costos_referencia.csv`)
- Motor puro y determinista: `reglas.ts` (R1 reubicar, R2 mitigar, R3 vigilar y controlar, R4 comunicar, en ese orden), `simulacion.ts` (recalcula `Puntaje = min(100, 100·A·(w1·VF+w2·VS)·E / R_ref)` con efectos de las medidas), `plan.engine.ts` (orden por IP, meta, sensibilidad ±20 %, regla citada por zona), `costos.ts` (costeo opcional).
- Puerto `RiesgoPort` (`riesgo.port.ts`) + adaptador Postgres `pg-riesgo.adapter.ts` (lee `resultado_riesgo` ⨝ `inmueble` ⨝ `hogar` de la edición publicada). `PlanModule` registrado (append) en `app.module.ts`.
- Sin `any`, sin KPIs ni metas fijas: todo sale de los datos; umbrales y coeficientes viven en `config.ts` (perfil `PLAN-1`, supuestos de `docs/sdd/10`).

**Contratos** (roles: lectura `admin|planificador|campo`; simulación `admin|planificador`)
| Endpoint | Salida |
|---|---|
| `GET /api/plan` | `PlanZona[]` ordenado por `prioridad` (openapi.yaml) |
| `GET /api/plan/resumen` | meta global (inmuebles/personas, vulnerables en crítico antes/después), sensibilidad, supuestos, costo total |
| `GET /api/plan/:idZona` | zona + `detalle[]` por inmueble: medida, reglas, orden, puntaje antes/después |
| `GET /api/plan.csv` | entregable 3 (una fila por zona) |
| `POST /api/simulaciones` | `{zonas?, coeficientes?: {A,VF} en [0,1], cantidadesObra?}` → plan recalculado, etiqueta `simulacion_hipotetica`, no persiste. 400 en zona/coeficiente inválido |
Errores: 409 `SIN_EDICION_PUBLICADA`, 409 `PERFIL_RIESGO_INCONSISTENTE`, 503 `RIESGO_NO_DISPONIBLE`.

**Decisiones que conviene validar con Susie / mentoría**
1. **R1 por amenaza:** cada umbral de reubicación se compara solo con la variable de su amenaza (cauce→inundación, pendiente→deslizamiento, vegetación→incendio); `eventos_previos ≥ 4` aplica a todas. `docs/sdd/10` lo escribe con «o» sin acotar; cambiarlo es una línea en `reglas.ts`.
2. **Mejoramiento (VF×0.5)** solo en estado malo/regular y no en datos imputados (sin evidencia del estado real).
3. **Medida principal de la zona:** la más frecuente entre sus inmuebles altos/críticos (los medios solo cuentan si no hay altos/críticos). Un inmueble puede tener varias medidas (p. ej. mitigar + vigilar).
4. **Reubicar** reduce exposición, no riesgo físico: la meta separa `…PorReubicacion` de `…PorMitigacion` y marca `riesgoFisicoPersiste`.
5. **Costos:** reubicación, mejoramiento y visitas se cuentan por inmueble; muro/drenaje/obra/cortafuego dependen de metros/hectáreas que el sample no trae → quedan `null` («sin estimar») hasta que `POST /simulaciones` reciba `cantidadesObra`. No se inventan cantidades.
6. Perfil de riesgo: ver *Peticiones* en BOARD (perfil derivado; se valida con `verificarConsistencia`).

**Cómo probarlo**
- `cd api && npm install && npm test` → 39 pruebas (`vitest`): cálculo a mano (68.4 → 28.08), reglas, umbrales en el límite, desempates del orden, meta, monotonía de coeficientes, sensibilidad ordenada, determinismo, costeo, validación del servicio.
- Humo sobre el sample (aproximación desechable de OFICIAL-1 en Python, fuera del repo): 910 inmuebles → 409 bajo / 314 medio / 121 alto / 66 crítico (coincide con el prototipo de `09-risk-engine.md`). Plan: 14 zonas; 66 críticos → 4 residuales (62 bajan: 30 por mitigación y 32 por reubicación), 625 personas; menores de 5 en crítico 109→5. Son resultados de un cálculo de prueba, no cifras oficiales: las oficiales saldrán cuando exista T04.

**Abierto**
- Conectar al `RiskService` real cuando codex-risk lo publique (hoy lee `resultado_riesgo` directo). Petición abierta del perfil (BOARD).
- `campo` solo su zona (TODO, igual que T08). `/indicadores` y `/zonas` no son de T06: sin dueño.
- Dockerfile: añadí `COPY api/data ./data` (una línea) para el CSV de costos.
- `api/package.json`: añadí `vitest` y `npm test`. `api/package-lock.json` regenerado (`npm install` en un contenedor con acceso al registro). En `api/node_modules/` quedó una instalación parcial hecha desde esta máquina: bórrala y corre `npm ci`.
- Mitigar vs. reubicar como comparación explícita (bonus P1) queda a medias: hoy hay costo por zona y meta desglosada, falta la vista comparativa.
