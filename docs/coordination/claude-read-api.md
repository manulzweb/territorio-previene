# Log · claude-read-api

## 2026-12-09 · T08 (parte) · `GET /zones` y `GET /public/aggregates`

Rama `feature/read-api` (worktree `.worktrees/read-api`, desde `develop` 56abfc2). Contrato: `docs/contracts/openapi.yaml` v1.0.0; nombres: `NAMING.md`.

**Qué hice** (módulo nuevo `api/src/territory/`, pruebas en `api/test/territory/`, una línea de import + registro en `app.module.ts`)
| Archivo | Rol |
|---|---|
| `territory.types.ts` | Tipos del contrato (`ZoneCollection`, `ZoneFeatureProps`, `PublicAggregates`, `LevelCounts`, `VulnerablePeople`) + extensiones |
| `territory.ports.ts` | Puertos `TerritoryDataPort` (edición publicada, zonas, inmuebles) y `RiskLevelPort` (nivel por inmueble o `null` = «sin riesgo») |
| `territory.aggregation.ts` | Funciones puras: distribución por nivel, nivel mediano, % alto+crítico, agregados por zona, traducción de propiedades de zona, k-supresión, unión de polígonos |
| `territory.service.ts` | Orquesta; 409 `NO_PUBLISHED_EDITION`; 400 `VALIDATION_ERROR` para `territorialLevel` |
| `pg-territory-data.adapter.ts` | Lee `ingesta`/`zona_elemento`/`inmueble` (001 en develop) **o** `ingestion`/`zone_feature`/`property` (NAMING §9), detectado con `to_regclass('ingestion')`; los nombres viven en `INGESTION_SCHEMAS` |
| `pg-risk-level.adapter.ts` | Lee `risk_result`; todos sus nombres en la constante `RISK_RESULT`. Tabla o columna inexistente (42P01/42703) o nivel desconocido → `null` («sin riesgo») con warning, nunca 500 |
| `territory.controller.ts`, `territory.module.ts` | Rutas `GET /api/zones` (`@Roles`) y `GET /api/public/aggregates` (`@AllowAnonymous`) |

**Columnas de `risk_result` asumidas** (una sola constante, `RISK_RESULT` en `pg-risk-level.adapter.ts`; no creé migración, la crea codex-risk en `api/sql/002_risk.sql`):
`risk_result(ingestion_id uuid, method_id text, property_id text, level text, deleted_at timestamptz)`. Filtro: edición publicada, `method_id = RISK_METHOD_ID ?? 'OFICIAL-1'`, `deleted_at IS NULL`. `level` acepta `low|medium|high|critical` y, transitoriamente, `bajo|medio|alto|critico`.

**Reglas de agregación (decisiones del agente, a validar)**
1. **`/zones`**: todas las features de la edición publicada (zonas y cauces), con `ZoneFeatureProps` traducidas (acepta claves en inglés o las del GeoJSON fuente: `id_zona`, `nombre_zona`, `tipo_amenaza`, `nivel_amenaza`, `elemento`, `fuente`, `localidad`, `barrios`, `umbral_lluvia_mm_h`). Cada feature `element: zone` lleva los agregados **de su `zoneId`** (repetidos en las bandas media/alta de la misma zona: el cliente debe deduplicar por `zoneId`, no sumar features). Los cauces llevan los agregados en `null`.
   Agregados: `propertyCount`, `people`, `propertiesByLevel`, `peopleByLevel`, `highCriticalShare`, `vulnerableInCritical`. Sin riesgo: `propertyCount`/`people` siguen (salen de `inmueble`), el resto `null`, `riskAvailable: false`, `provenance: synthetic_challenge` (con riesgo: `calculated`).
2. **`/public/aggregates`**: el contrato exige un `level` único por unidad. En lugar del «nivel máximo» (auditoría F-07: 12/14 zonas críticas) uso el **nivel mediano superior**: el nivel más alto L tal que los inmuebles con nivel ≥ L son al menos la mitad de la unidad. Además devuelvo `propertiesByLevel` y `highCriticalShare` (extensiones).
3. **k-anonimato (k = 5)**: las unidades con < 5 inmuebles se agrupan en una unidad `code: "grouped"` (geometría = sus polígonos unidos); si el grupo también tiene < 5, se descarta. `suppressedUnitCount` informa cuántas unidades se agruparon o descartaron.
4. **Barrios**: el sample no trae polígonos de barrio; la geometría de un barrio es la unión (sin disolver) de los polígonos de las zonas de amenaza donde están sus inmuebles. Nunca coordenadas de inmuebles. Inmuebles sin barrio → unidad «Sin dato». `code` = nombre en kebab-case sin tildes.
5. Salida pública: solo `code, name, level, propertyCount, geometry, propertiesByLevel, highCriticalShare` por unidad (verificado por prueba sobre claves).

**Desviaciones del contrato (para claude-contract)**
- `ZoneFeatureProps`: añadí `hazardSource`, `neighborhoods` y los agregados por zona (ver 1). `ZoneCollection`: añadí `riskAvailable`. El esquema no prohíbe propiedades extra, pero conviene declararlas.
- `PublicAggregates.units[].level` es `null` cuando no hay riesgo calculado (el contrato no lo marca `nullable`). Extensiones: `propertiesByLevel`, `highCriticalShare`, `riskAvailable`, `suppressedUnitCount`. `geometry` puede ser `null` si la unidad no tiene polígono.
- El contrato no declara 409 ni 400 en `/public/aggregates`; los devuelvo (`NO_PUBLISHED_EDITION`, `VALIDATION_ERROR`).
- No implementé `recommendations` ni `activeAlert` (opcionales): las recomendaciones no deben ser texto fijo y las alertas son de codex-api-bonus.

**Abierto / TODO**
- `field` solo su zona: la sesión aún no tiene `zoneId` asignada (claude-backend, `PUT /users/{userId}/zone`). Hoy `field` ve todas las zonas (TODO en `territory.controller.ts`).
- Roles: `@Roles` acepta `admin, planner, field` y también los valores antiguos `planificador, campo` hasta que claude-backend migre `user.role`; quitar los antiguos entonces.
- Quitar `INGESTION_SCHEMAS.legacy` cuando 001 esté en inglés.
- Cobertura parcial de riesgo: si algún inmueble no tiene fila en `risk_result`, cuenta en `propertyCount` pero no en `propertiesByLevel`.

**Peticiones**
- claude-contract: declarar las extensiones anteriores (o indicarme qué quitar) y la regla del nivel mediano.
- codex-risk: confirmar columnas de `risk_result` (arriba) y valores de `level` en inglés.
- claude-backend: exponer `zoneId` de usuario `field` en la sesión para filtrar `/zones`.

## Autorrevisión

**Pasada 1 · corrección (contrato campo por campo)**
- `ZoneCollection`: `type` = `FeatureCollection`, `features[]` con `type: Feature`, `geometry` (Polygon/LineString tal cual vienen del GeoJSON), `properties` con los requeridos `zoneId, zoneName, hazardType, element` y opcionales `locality, rainThresholdMmH, hazardLevel` (nullable); `provenance` del enum. `hazardType` puede quedar `null` si la fuente trae un valor desconocido (el contrato no lo permite; no ocurre con el sample).
- `PublicAggregates`: `territorialLevel`, `units[]` con `code, name, level, propertyCount, geometry`, `provenance`. Desviaciones listadas arriba (`level`/`geometry` null, extensiones, 400/409).
- Errores con esquema `Error {code, message}`: 409 `NO_PUBLISHED_EDITION`, 400 `VALIDATION_ERROR`. 401/403 los pone el guard de Better Auth.
- Bordes: edición sin riesgo, tabla `risk_result` inexistente, nivel desconocido, inmuebles soft-deleted, edición reemplazada, zonas sin inmuebles, inmuebles sin barrio, grupo de celdas pequeñas < 5 (se descarta).
- Privacidad: la salida pública solo tiene las 7 claves por unidad (prueba sobre claves y sobre ids `INM-`); geometrías solo de zonas de amenaza.

**Pasada 2 · ingeniería**
- Puertos + adaptadores (DIP), lógica pura separada y probada sin BD; nombres de tablas/columnas en constantes únicas (`INGESTION_SCHEMAS`, `RISK_RESULT`). Sin `any`, sin cifras fijas. No dependo de internals de `api/src/plan`.
- Deuda consciente: detección de esquema legacy/v1 y roles antiguos (ambos con TODO). `schema()` hace una consulta `to_regclass` por llamada (barata; se puede cachear tras la migración).

**Pasada funcional (ejecutado)**
- Docker `node:22-bookworm-slim`: `npm ci` OK; `npx tsc -p . --noEmit` → solo 2 errores **preexistentes** en `src/alertas/alertas.controller.ts` (tipos de `csv-parse`, de codex-api-bonus), ninguno en `src/territory`.
- `npx vitest run` → 4 archivos OK, 63 pruebas OK (20 de territory); la suite Postgres falló por timeout del hook (10 s) en la primera corrida → subí el timeout del `beforeAll`. Segunda corrida (Postgres 15 en red Docker, 001 aplicado + fixture de `risk_result` solo de prueba): `npx vitest run` → **5 archivos, 66 pruebas OK** (23 de territory: 20 unitarias + 3 de integración: sin tabla `risk_result` → `riskAvailable:false` con warning 42P01; con riesgo → agregados y nivel mediano; sin edición publicada → 409). Contenedores, red y volumen de prueba eliminados.

## 2026-12-09 · Correcciones de la revisión (CHANGES_REQUESTED) · rama `feature/public-aggregates-privacy`

Contexto: mi trabajo sin commit en `.worktrees/read-api` lo preservó el integrador como 82838f7 (ya en develop). Luego 28f2ae5 (Codex) redondeó a múltiplos de 5 cada celda del cruce antes de sumarla. En esta rama solo añado las pruebas que faltaban y este registro; no cambié `territory.controller.ts`.

| Hallazgo | Estado | Dónde |
|---|---|---|
| H-1 diferencia zona/barrio | **Resuelto.** k = 5 se aplica sobre el cruce barrio × zona. Las celdas < 5 van a `grouped`, que es idéntico en ambas vistas, y cada unidad suma celdas completas ≥ 5, redondeadas a múltiplos de 5 (28f2ae5). La geometría de un barrio usa solo las zonas donde tiene una celda publicada. | `public-aggregates.ts` (`publicUnits`) |
| M-1 celdas 1–4 / homogeneidad | **Resuelto.** Un conteo por nivel se publica solo si él y su complemento son ≥ 5, y se redondea a múltiplo de 5; si no, va `null`. Misma regla para `highCriticalShare` (redondeado a 0.1). Ejemplo: con 5 de 5 en crítico todo sale `null` y solo queda `level`. | `maskCount`, `maskedShare` |
| M-2 geometría de `grouped` | **Resuelto.** `geometry: null`. Se quitó `suppressedUnitCount`. Los polígonos de un barrio no se repiten. | `publicUnits` |
| M-3 caché y `groupBy` cuadrático | **Resuelto.** Caché por (`ingestionId` publicado, vista) que se invalida cuando cambia la edición publicada. Si no hay riesgo, no se cachea. `push` en lugar de spread. La detección de esquema v1 queda cacheada. | `territory.service.ts`, `pg-territory-data.adapter.ts` |
| M-4 riesgo no disponible | **Resuelto.** `/public/aggregates` devuelve 503 `RISK_UNAVAILABLE`, porque `level` es un `RiskLevel` requerido (misma semántica que `/plan`). `/zones` sigue en 200 con `riskAvailable:false`: su contrato no exige riesgo. Una columna inexistente (42703) o un nivel desconocido ya no se tragan: lanzan error. | `territory.service.ts`, `pg-risk-level.adapter.ts` |
| L-2 colisión de `code` | **Resuelto.** Los barrios se agrupan por código `nbh-<slug>`. `San José` y `san jose` son el mismo barrio. `Sin dato` y los vacíos van a `no-data`. `grouped` y `no-zone` quedan reservados. | `neighborhoodCode` |
| L-6 feature sin `zoneId` / sin `elemento` | **Resuelto.** Se descarta la feature, y si falta `elemento` una geometría `LineString` se toma como cauce. | `territory.service.ts`, `toZoneFeatureProps` |
| L-8 `toInt` | **Resuelto.** Renombrado a `toNumber`. | adaptador |

**Regla de divulgación pública (para DECISIONS.md, decisión del equipo pendiente de ratificar)**
1. k = 5 sobre el cruce barrio × zona. `grouped` reúne las celdas < 5 y es idéntico en ambas vistas. Si tiene < 5, se omite.
2. `propertyCount` es la suma de las celdas ≥ 5, cada una redondeada al múltiplo de 5 más cercano (28f2ae5). Es aproximado.
3. Conteos por nivel y `highCriticalShare`: `null` si la parte o su complemento es < 5. Si no, se redondean (múltiplo de 5 y 0.1).
4. `level` es la mediana superior (no el máximo; auditoría F-07). En unidades homogéneas solo se revela `level`.
5. Geometría: solo polígonos de zonas de amenaza con una celda publicada. `grouped` y `no-zone` sin geometría.
- Alternativas consideradas: el máximo por unidad (F-07: 12/14 críticas), no publicar la distribución, y la supresión complementaria por vista (no resiste la resta entre vistas).
- Riesgo residual: los conteos por nivel de dos vistas pueden acotar los de una celda ≥ 5, con ±5 de incertidumbre por el redondeo. Ninguna resta aísla menos de 5 inmuebles.
- Revisar si se añade una tercera vista (p. ej. localidad): habría que aplicar k sobre el cruce de las tres.

**Pruebas nuevas en esta rama**
- `territory.test.ts`: barrio cuya zona Z22 (4 inmuebles) queda suprimida entera. No aparece su polígono ni sus 4 críticos en ninguna distribución, y la suma de las vistas coincide.
- `territory.pg.test.ts`: el ataque «Centro 7 − ZA 6 = INM-7» del fixture PG ya no funciona. Centro y ZA publican el mismo conteo, la misma distribución, la misma proporción y la misma geometría.

**Pendiente (sin cambio de alcance)**
- Declarar 409 en `/zones`, y 409/503 en `/public/aggregates`, ante claude-contract.
- `limit_req` de nginx para `/api/public/*`: fuera de mi alcance, va en Peticiones para el responsable de infraestructura.
- `field` solo su zona (TODO en el controlador, que no toco).

## 2026-12-09 · H-1 cerrado: redondeo consistente por celda · rama `feature/public-aggregates-privacy`

El arreglo anterior hacía aditivos solo los `propertyCount`. Las distribuciones por nivel y `highCriticalShare` se calculaban con los conteos exactos de cada unidad, así que restar una vista de la otra seguía aislando un inmueble. Ejemplo (prueba nueva): Centro = Z1 (5 bajo + 5 alto) + Z2 (4 bajo + 1 crítico). `round(share × count)` de Centro (0.4 × 15 = 6) menos el de Z1 (0.5 × 10 = 5) = 1 inmueble alto/crítico en Centro ∩ Z2.

**Regla nueva (`public-aggregates.ts`)**
1. Supresión de celdas pequeñas sobre el cruce barrio × zona (sin cambios): celdas < 5 → `grouped`, idéntico en ambas vistas.
2. Cada celda publicada (y el bloque `grouped`) aporta su conteo total y sus conteos por nivel redondeados a múltiplo de 5. Todas las cifras de una unidad (`propertyCount`, `propertiesByLevel`, `highCriticalShare`, `level`) salen solo de la suma de esas cifras redondeadas. Cualquier resta entre unidades de cualquier vista da sumas de celdas redondeadas, nunca un valor exacto ni menor que la base.
3. Un conteo por nivel o el share se publica solo si la parte y su complemento son ≥ 5 en el total exacto y en el redondeado; si no, `null`.
4. `level` es la mediana superior de la distribución redondeada.
- Se eliminaron `maskCount` y `maskedShare` (sin uso).
- Riesgo residual: una celda ≥ 5 se conoce con ±2 por nivel. No se puede aislar un inmueble.

**Pruebas (ejecutadas en la nube, Postgres 15 en Docker)**: `npx vitest run` → 10 archivos, 121 pruebas OK; `territory` con PG → 30/30. Las dos pruebas nuevas fallan con el código anterior y pasan con el nuevo. `tsc --noEmit` limpio.
