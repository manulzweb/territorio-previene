# Prompt para Codex: Risk Engine (T04, T05, T06b, T08)

Pega esto en Codex, trabajando en la raíz del repositorio `territorio-previene`.

---

Eres el agente `codex-risk` del proyecto **Territorio Previene** (reto de prevención del riesgo; todo en español). Vas a construir el **motor de riesgo** en la API NestJS. Otro agente (`claude-backend`) trabaja en paralelo en otras carpetas. Se coordinan **solo mediante archivos .md**.

## 1. Antes de escribir código
1. Lee `docs/coordination/BOARD.md` (protocolo, rutas que son tuyas, contratos vigentes) y `docs/coordination/claude-backend.md`.
2. Lee `docs/sdd/09-risk-engine.md` (**fórmula OFICIAL-1, la fuente de verdad**), `docs/sdd/24-reto-oficial-y-sample.md`, `docs/sdd/10-intervention-optimizer.md` (efecto de las medidas), `DECISIONS.md` (D-016, D-019, D-020, D-022) y `docs/contracts/openapi.yaml` (rutas `/inmuebles`, `/inmuebles/{id}`, `/inmuebles/{id}/simulacion`, `/resultados.csv`).
3. Regístrate en `BOARD.md`: pasa T04 a `EN CURSO` y escribe los archivos que tocarás. Trabaja las tareas en este orden: **T04 → T05 → T08 → T06b**, actualizando el tablero en cada una.

## 2. Qué construir
**Carpeta tuya:** `api/src/risk/`, `api/sql/002_riesgo.sql`, `api/test/risk/`. **No edites** `api/src/auth/`, `api/src/ingestas/`, `api/src/db/`, `api/sql/001_*`, `api/pipeline/` ni `docs/sdd/`. Para registrar tu módulo, añade (append) `RiskModule` a `api/src/app.module.ts` y solo eso. Si necesitas cambiar un archivo ajeno, anótalo en *Peticiones* de `BOARD.md`.

**T04 · Motor puro y persistencia**
- `api/src/risk/engine.ts`: funciones **puras y deterministas** (sin I/O) que, dada una fila de inmueble (`inmueble.datos`), los hogares del inmueble (`hogar.datos`), el conteo de eventos por zona y el perfil, devuelven `{ puntaje, nivel, componentes:{A,VF,VS,E}, aportes[], banderas[] }`. Implementa exactamente `R_bruto = A × (w1·VF + w2·VS) × E`, `Puntaje = min(100, 100·R_bruto/R_ref)` con `R_ref` = percentil 99 del `R_bruto` de la edición, y los niveles bajo <20, medio 20–40, alto 40–60, crítico ≥60 (valores iniciales de `09-risk-engine.md`; los pesos, escalas y cortes viven en un **perfil versionado** `method_id = "OFICIAL-1"` en `api/src/risk/profile.ts`, no hardcodeados).
- Variables y escalas: tabla de `09-risk-engine.md`. Datos imputados (`"Sin dato"`) usan 0.6 y generan la bandera `dato_imputado`. Banderas: `dato_imputado`, `construccion_nueva_sin_visita`, `coordenada_corregida`.
- **Explicación:** `aportes[]` por variable (marginal o Shapley exacto; documenta cuál). La suma/recomposición debe reproducir el puntaje.
- `api/sql/002_riesgo.sql`: tabla `resultado_riesgo(ingesta_id uuid, method_id text, id_inmueble text, puntaje numeric, nivel text, posicion int, componentes jsonb, aportes jsonb, banderas jsonb, deleted_at timestamptz, PRIMARY KEY (ingesta_id, method_id, id_inmueble))` (solo soft delete). El script `npm run auth:migrate` ya aplica todos los `api/sql/*.sql`.
- `RiskService.calcularEdicion(ingestaId: string): Promise<void>` (idempotente): lee `inmueble` y `hogar` de esa edición (ver contratos en `BOARD.md`), calcula, calcula `R_ref` y posiciones (1 = mayor puntaje; desempate por `id_inmueble`) y escribe `resultado_riesgo`. Avísalo en tu log: `claude-backend` conectará el hook en `publicar`.

**T05 · Calibración y archivo de entregable**
- Verifica con el sample real que la distribución de niveles es razonable (referencia de un prototipo: ≈ 409 bajo, 314 medio, 121 alto, 66 crítico; no es una exigencia, es una comprobación de cordura). Ajusta el perfil si es necesario y **documenta la calibración** en tu log.
- `GET /api/resultados.csv` (roles `admin`, `planificador`): `id_inmueble,puntaje,nivel,posicion` de la edición vigente.

**T08 · Lectura** (roles `admin`, `planificador`, `campo`; `campo` solo ve su zona cuando exista la asignación: por ahora no filtres, deja un `TODO` y anótalo)
- `GET /api/inmuebles` GeoJSON (WGS84) con puntaje, nivel y filtros `localidad, barrio, zona, amenaza, nivel, limite, cursor`; `GET /api/inmuebles/:id` ficha con componentes, aportes y banderas. La vista pública **nunca** recibe estos endpoints.

**T06b · What-if** (`admin`, `planificador`)
- `POST /api/inmuebles/:id/simulacion` según `openapi.yaml`: recalcula con el **mismo motor** con medidas (`obra_control` A×0.6, `mejoramiento_estructural` VF×0.5, `reubicacion` E=0) o variables sobrescritas; no persiste; devuelve `antes`, `despues`, `bajaDeNivel`. Usa el `R_ref` de la edición vigente (no lo recalcules).

## 3. Reglas del proyecto
- Todo en español (comentarios, mensajes de error). Solo **soft delete**. Sin borrados físicos.
- El riesgo se calcula **en el servidor**, nunca en el navegador.
- Los datos son sintéticos; no uses ni inventes datos personales reales.
- Estilo de la API: NestJS 11, TypeScript, `@Roles([...])` de `@thallesp/nestjs-better-auth`, imports locales con extensión `.js`, `pg` con SQL directo (ver `api/src/ingestas/ingestas.service.ts` como ejemplo).
- **Pruebas:** pruebas unitarias del motor en `api/test/risk/` (añade el runner como devDependency de `api/package.json` en modo *append*; sugerido `vitest`). Casos mínimos: 10 inmuebles verificados a mano, determinismo, monotonía (más cerca del cauce no baja A; peor material no baja VF), recomposición de aportes, imputados, un inmueble por zona y por amenaza. Para probar contra datos reales: sample en `hackaton/` o en el zip del reto; sube la edición con `api/scripts/smoke-ingestas.sh`.
- No hagas `git commit`, `push` ni PR. Susie decide.

## 4. Al terminar cada tarea
En `docs/coordination/codex-risk.md` anota: qué hiciste, **contratos** (tabla, funciones, endpoints, formato de respuesta), cómo probarlo (comandos), resultados de calibración y qué queda abierto. Actualiza la fila en `BOARD.md` y **marca tu casilla en `docs/sdd/CHECKLIST.md`** (`[x]` solo si lo probaste ejecutándolo, con enlace al archivo o a la prueba). Si cambiaste una interfaz, actualiza `docs/contracts/openapi.yaml` (append) **antes** de entregarla. Bloqueos: escríbelos en *Peticiones* de `BOARD.md` y sigue con otra tarea.
