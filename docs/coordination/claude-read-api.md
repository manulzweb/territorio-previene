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
