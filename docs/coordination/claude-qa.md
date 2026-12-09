# claude-qa — Verificación independiente QA + DevOps

- **Agente:** `claude-qa` (verificador independiente; solo evidencia, no corrige código).
- **Fecha de ejecución:** 2026-12-09, 13:00–14:15 (hora local del host). Time box agotado; el motor de Docker Desktop dejó todos los contenedores (de todos los agentes) en estado `Dead` hacia las 14:05.
- **Árbol verificado:** el árbol de trabajo cambió durante la verificación (otros agentes editan en paralelo). Se usaron tres instantáneas, todas copiadas a un directorio temporal fuera del repo:
  - `snap` = copia del árbol local a las 13:00 (antes de la fusión; `api/` sin `src/risk`, `web/` antiguo, `openapi.yaml` local modificado).
  - `branch` = `git archive origin/claude/project-thread-9bz05l` (commit `137a3aa`, incluye `fd82834` y `267a6d4`).
  - `dev` = `git archive 56abfc2` (HEAD de `develop` en ese momento: "baseline snapshot", que ya fusiona web + risk). `dev/web` es idéntico a `branch/web` salvo CRLF.
  - `docker compose` se ejecutó contra el árbol **vivo** del repo (solo lectura), tal y como estaba en el momento del build.
- **Sample oficial:** copia local del sample sintético del reto (`inmuebles.csv`, `hogares.csv`, `zonas_amenaza.geojson`…), sin modificar.
- **Entorno:** Windows 11, Docker Desktop (VM con 3,7 GiB compartida con otros agentes; muy cargada: `npm ci` ≈ 17 min, `pnpm install` ≈ 17 min), contenedores `node:22-bookworm-slim`, Python 3.12 del host en un venv temporal (pandas 3.1.2, geopandas 1.2.1, shapely 2.2.0, pytest 9.2.0).
- Ningún secreto ni teléfono se copia en este informe. Las credenciales de prueba de compose se generaron al azar en un archivo temporal fuera del repo y se destruyeron con `down -v`.

## 1. Resumen por gate

| Gate | Paso | Resultado | Evidencia clave |
|---|---|---|---|
| A | `api` `npm ci` (snap) | PASS | `EXIT npm ci=0` |
| A | `api` `npx tsc -p . --noEmit` (strict: `strict:true`, `strictPropertyInitialization:false`) | **FAIL** | `EXIT tsc=2`: 2 × `TS2345` en `src/alertas/alertas.controller.ts:29` y `:31` (`columns: boolean` no asignable a `true`; el objeto `opciones` de la línea 28 ensancha el literal) |
| A | `api` `npm test` (vitest) | PASS | `Test Files 2 passed (2)  Tests 39 passed (39)` (`test/plan/plan.service.test.ts` 6, `test/plan/plan.test.ts` 33). Confirma la cifra de claude-plan. Todas las pruebas usan un `RiesgoPort` falso: no ejercitan Postgres ni el motor de riesgo real. |
| A | `api` `npm run build` | **FAIL** | `EXIT build=2` (mismos 2 × TS2345; `tsc` emite JS pero sale con código 2) |
| A | `web` local (snap) install/typecheck/lint/test/build | PARTIAL: install PASS; resto NOT RUN | `pnpm install --frozen-lockfile` → `Done in 16m 40.5s`, `EXIT install=0`. `pnpm typecheck` llevaba >35 min (VM saturada por varios agentes) cuando el motor de Docker dejó todos los contenedores en estado `Dead` (≈14:05); no hay resultado de typecheck/lint/test/build. |
| A | `web` rama `origin/claude/project-thread-9bz05l` | PARTIAL: install PASS; resto NOT RUN | `Done in 16m 38.6s`, `EXIT install=0`; mismo corte del motor Docker durante `typecheck`. Diferencia estática local→rama: la rama añade `features/comunicaciones` (wizard de notificaciones), `features/familia` (ficha + consentimiento), alertas simuladas e indicadores con meta; consume además `/alertas`, `/notificaciones*`, `/familia/ficha`, `PUT /familia/consentimiento`. `56abfc2` contiene la web de la rama (idéntica salvo CRLF). Riesgo no verificado: en HEAD, `pnpm gen:api` genera tipos desde el contrato en inglés mientras `web/src` llama rutas en español; es probable que `typecheck` falle allí. |
| A | OpenAPI `docs/contracts/openapi.yaml` | **FAIL (snap) / PASS (HEAD)** | `openapi-spec-validator`: la versión local de las 13:00 (`0.4.0`) es **inválida** (`tags[0]`: mapeo de flujo YAML con comas sin comillas, `openapi.yaml:13-15`). La versión en `56abfc2`/árbol vivo (`1.0.0`, 36 rutas) es **válida**, pero renombró todas las rutas al inglés (`/ingestions`, `/properties`, `/zones`, `/public/aggregates`, `/family/profile`…) y **ni la API ni el frontend las implementan** (ver §4). |
| B | Pipeline Python sobre el sample crudo | PASS | `915 recibidos -> 5 duplicados -> 3 coordenadas -> 6 barrios -> 37 vacíos -> 910 inmuebles válidos` / `41 construcciones 2026 (30 sin visita)`; `EXIT pipeline=0` |
| B | `pytest` del pipeline con `TP_SAMPLE_DIR` | PASS | `3 passed in 13.12s` |
| B | Verificación independiente de la salida (script propio sobre los CSV/JSON generados) | PASS | ver §3.1 |
| B | Núcleo de riesgo (`api/src/risk`, commit `267a6d4`) compila (strict) | PASS | `EXIT risk tsc strict=0` |
| B | Regresión `test/risk/risk-regression.cjs` | PASS | `EXIT regression=0`; distribución 482/283/90/55; personas 1639/1659/692/570; p99 = 37,234; 37 imputados; 14 zonas |
| B | Hallazgos de auditoría F-01 / F-02 / F-03 | **CONFIRMADOS** | ver §3.2 |
| B | `api/src/plan` puede consumir el motor | **FAIL** | No existe `RiskService.calcularEdicion` ni ninguna migración que cree `resultado_riesgo` (solo `api/sql/001_ediciones.sql` y `003_bonos.sql`; no hay `002_*`). `pg-riesgo.adapter.ts:71` y `familia.service.ts:89` leen una tabla que nadie crea ni llena. |
| C/F | `docker compose build` | **FAIL / NOT COMPLETED** | 1.er intento: `failed to receive status: rpc error: code = NotFound` (BuildKit saturado). 2.º intento (`COMPOSE_BAKE=false`): detenido por QA a los 29 min, aún en `pnpm install` del frontend con `ERR_SOCKET_TIMEOUT`/`EAI_AGAIN` contra el registro (6 KiB/s). Independientemente de la red, la imagen `api` no puede construirse: `api/Dockerfile:9` ejecuta `npx tsc -p .` sobre el mismo `alertas.controller.ts` (idéntico en snap, `56abfc2` y árbol vivo) que falla con código 2 (QA-01). |
| C/F | `up -d`, health, migraciones, seed admin, smoke RBAC/ingestas | **NOT RUN** | Sin imágenes. Se ejecutó `docker compose -p previa-qa … down -v` (`EXIT down=0`); no quedan contenedores `previa-qa`/`territorio-*`. Leídos `seed-admin.ts` (`ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_NAME`), `smoke-rbac.sh` y `smoke-ingestas.sh`; quedan listos para cuando compile la API. Nota: ambos smokes golpean la API directamente (`:3000`/`API_PORT`), no a través de nginx, así que no detectarían QA-02. |
| C/F | Seguridad rápida | ver §3.4 | |

## 2. Matriz de estado por módulo

Estados: NOT_STARTED, PARTIAL, IMPLEMENTED (el código existe), INTEGRATED (funciona con dependencias reales), VERIFIED (cumple criterios funcionales con evidencia reproducible), BLOCKED.

| Módulo | Estado | Justificación (evidencia) |
|---|---|---|
| Data pipeline (Python, T02) | **VERIFIED** | Ejecutado sobre el sample crudo; todas las cifras del reto salen de la salida, no de constantes; integridad referencial 0 huérfanos; imputación marcada; pytest 3/3. |
| Ingesta / ediciones | **IMPLEMENTED** | Controlador, servicio, runner del pipeline y esquema SQL existen; no se pudo ejecutar contra Postgres (imagen de API no compila). Sin pruebas automatizadas. |
| Auth / RBAC | **IMPLEMENTED** | Better Auth + plugin admin, 4 roles, `@Roles` en controladores, hooks de soft delete; smoke RBAC no ejecutado (sin API en marcha). |
| Risk engine | **PARTIAL** | Núcleo puro TS compila y pasa su regresión, pero no está integrado: ningún adaptador lo invoca, no hay tabla `resultado_riesgo`, no acepta la salida del pipeline (F-03), y el ranking/what-if tienen F-01/F-02. |
| Intervention / plan engine | **IMPLEMENTED** (BLOCKED para integración) | 39 pruebas unitarias en verde con puerto falso; en ejecución real depende de `resultado_riesgo`, que no existe → `RiesgoNoDisponibleError`. Además el árbol vivo está en pleno renombrado (`plan/*.ts` → `costs.ts`, `risk.port.ts`, `rules.ts`…, sin commitear). |
| Simulación | **IMPLEMENTED** (BLOCKED) | `POST /api/simulaciones` existe y depende del plan; `POST /inmuebles/{id}/simulacion` del contrato no existe en la API. |
| Alertas | **BLOCKED** | `alertas.controller.ts` rompe `tsc` (TS2345, líneas 29/31) → el build de la imagen de la API falla. |
| Notificaciones | **IMPLEMENTED** | Controlador + servicio + proveedor simulado; sin prueba automatizada ni de integración ejecutada. El frontend de la rama sí llama `GET/POST /notificaciones` y `POST /notificaciones/{id}/aprobar` (coinciden con la API). |
| Ficha de familia | **PARTIAL** | `GET /api/familia/ficha` y `POST /api/familia/consentimiento` existen, pero: (a) depende de `resultado_riesgo`; (b) no existe endpoint para crear invitaciones (`POST /hogares/{id}/invitacion`) ni registro (`/invitaciones/{token}/registro`), así que ningún usuario `familia` puede vincularse; (c) el frontend llama `PUT /familia/consentimiento` y la API expone `POST`. |
| API de lectura (inmuebles/zonas/indicadores/publico) | **PARTIAL** | Solo `GET /api/indicadores` existe (y depende del plan → riesgo). `/inmuebles`, `/inmuebles/{id}`, `/zonas`, `/publico/agregados`, `/resultados.csv`, `/config`, `/capas/*` **no existen** en la API. |
| Frontend shell | **IMPLEMENTED** | Dependencias instalan con lockfile congelado (local y rama); typecheck/lint/test/build no completados en esta sesión (motor Docker caído). |
| Mapa GIS | **IMPLEMENTED** | MapLibre + deck.gl en `web/src/map`; solo probado con MSW/fixtures; sin API real de `/zonas` ni `/inmuebles` no puede pintar datos reales. |
| Integración frontend–API | **BLOCKED** | (1) `web/nginx.conf:9` `proxy_pass http://api:3000/;` elimina el prefijo `/api/`, y todos los controladores están bajo `api/...` (ver §3.3); (2) 13 de las 20 llamadas tipadas del frontend apuntan a rutas que la API no implementa; (3) el contrato de HEAD está en inglés y el frontend/API en español. |
| Docker / compose | **BLOCKED** | Imagen `api` falla en `tsc` (QA-01); proxy nginx mal prefijado (QA-02); `container_name` fijos (QA-12). |
| CI | **PARTIAL** | Solo `.github/workflows/web-ci.yml` (web: install, gen:api, typecheck, lint, format, test, build, e2e con MSW). No hay CI para `api/` (tsc/vitest), el pipeline Python, la regresión de riesgo ni `docker compose build`; por eso el TS2345 de `alertas` no lo detecta ningún job. |

## 3. Evidencia detallada

### 3.1 Pipeline de datos (Gate B.4)

Salida verificada con un script independiente (no reutiliza el código del pipeline) sobre `inmuebles_limpios.csv`, `hogares_limpios.csv` y `reporte_calidad.json`:

| Criterio | Esperado | Observado en la salida |
|---|---|---|
| Recibidos / únicos / duplicados | 915 / 910 / 5 | crudo 915 filas, 910 `id_inmueble` únicos; salida 910 filas, `is_unique=True` |
| Coordenadas invertidas corregidas | 3 | `coordenada_corregida=True` en INM-00067, INM-00142, INM-00259 |
| Barrios normalizados | 6 | 6 filas `barrio_normalizado=True` (p. ej. `LA ESPERANZA`→`La Esperanza`, `VILLA DEL SOL`→`Villa del Sol`) |
| Inmuebles con material/estado imputado y marcado | 37 | material `Sin dato` 15 (=`material_imputado` 15), estado `Sin dato` 22 (=`estado_imputado` 22); `dato_imputado` 37 inmuebles; 0 `Sin dato` sin marca |
| Hogares / personas | 1220 / 4560 | 1220 hogares; Σ personas inmuebles 4560 = Σ personas hogares 4560 |
| Zonas de amenaza | 14 | 14 `id_zona` únicos en el GeoJSON (35 features: 28 polígonos + 7 líneas de cauce); 14 usadas por inmuebles |
| Construcciones 2026 | 41 | 41 (`construccion_nueva`), 30 sin visita técnica |
| Integridad `hogar.id_inmueble` | 0 huérfanos | 0 (y 0 en el crudo) |
| Integridad `inmueble.id_zona` | 0 huérfanos | 0 |
| Teléfonos | ninguno en claro | 0 números de 10 dígitos en las 3 salidas. `hogares_limpios.csv` conserva la columna `telefono_enmascarado` (1220 valores con formato `NNN***NNNN`, ya enmascarados en el sample). |

Observaciones: INM-00873 queda 0,0002° al norte del bbox estricto de las zonas (dentro del margen de 0,1° del pipeline); no es un error de inversión.

### 3.2 Núcleo de riesgo (Gate B.5)

- Compilación estricta aislada de `api/src/risk/*.ts` (commit `267a6d4`, también presente en `56abfc2`): `EXIT risk tsc strict=0`.
- Regresión oficial del commit: `EXIT regression=0` con el fixture de prueba (`test/risk/sample-fixture.py`, que imputa con la **moda** y lee el CSV crudo).
- **F-01 CONFIRMADO.** 10 inmuebles quedan con `puntaje=100` (p99 = 37,234) y se ordenan por id: posición 1 = INM-00062 (raw 48,26), posición 6 = INM-00352 (raw 57,34, el mayor riesgo real), posición 8 = INM-00473 (raw 44,12, el tercero real).
- **F-02 CONFIRMADO (con matiz).** De 7 inmuebles con raw > 1,05×p99, 6 muestran **0** de reducción con `coef_VF=0.9`. El ejemplo concreto de la auditoría no se reproduce: INM-00084 tiene raw 37,41 (≈1,005×p99), no 1,10×p99, y con `coef_VF=0.9` baja 100 → 92,10.
- **F-03 CONFIRMADO.** Con un fixture construido desde `inmuebles_limpios.csv` del pipeline (conservando `"Sin dato"` y las banderas `material_imputado`/`estado_imputado`), `calibrate` lanza `Unknown condition` (`risk-engine.ts:51`, mapa `condition` en `risk-profile.ts` sin clave `Sin dato`).
- **Consumo desde `api/src/plan`:** no hay `RiskService.calcularEdicion` en ningún archivo; `PublishedRiskService` (`published-risk-service.ts`) define `PublishedEditionReader` pero nadie lo implementa; ninguna migración crea `resultado_riesgo`. `ingestas.service.ts` (`publicar`, línea ~105) no calcula riesgo al publicar, y `kpis()` devuelve `riesgo: null` (línea ~163).

### 3.3 Contrato vs. controladores (Gate A.3)

Rutas implementadas en `api/src/**/*.controller.ts` (todas bajo prefijo `api/`):
`GET health`, `GET me`, `GET admin/ping`, `GET planificador/ping`, `POST|GET ingestas`, `GET ingestas/:id`, `GET ingestas/:id/errores`, `POST ingestas/:id/publicar|rechazar|restaurar`, `GET admin/kpis`, `GET alertas`, `GET indicadores`, `GET plan`, `GET plan/resumen`, `GET plan.csv`, `GET plan/:idZona`, `POST simulaciones`, `GET familia/ficha`, `POST familia/consentimiento`, `GET|POST notificaciones`, `POST notificaciones/:id/aprobar`.

Contra el contrato **local 0.4.0** (rutas en español, 35 operaciones):
- Implementadas y declaradas (17): `/me`, `/ingestas` (GET, POST), `/ingestas/{id}`, `/ingestas/{id}/errores`, `/ingestas/{id}/publicar`, `/ingestas/{id}/rechazar`, `/admin/kpis`, `/alertas`, `/plan`, `/simulaciones`, `/indicadores`, `/familia/ficha`, `/familia/consentimiento` (POST), `/notificaciones` (GET, POST), `/notificaciones/{id}/aprobar`.
- Declaradas y **no implementadas** (18): `GET /config`, `POST /inmuebles/{id}/simulacion`, `GET /capas/estaciones-lluvia`, `GET /capas/eventos-historicos`, `GET /inmuebles`, `GET /inmuebles/{id}`, `GET /resultados.csv`, `GET /zonas`, `GET /publico/agregados`, `GET|POST /usuarios`, `POST /usuarios/{id}/desactivar`, `POST /usuarios/{id}/restaurar`, `PUT /campo/{usuarioId}/zona`, `GET|POST /visitas`, `POST /hogares/{id}/invitacion`, `POST /invitaciones/{token}/registro`.
- Implementadas y **no declaradas**: `/health`, `/admin/ping`, `/planificador/ping`, `/ingestas/{id}/restaurar`, `/plan/resumen`, `/plan.csv`, `/plan/{idZona}`.
- Contrato de la rama (`branch/docs`): igual salvo `PUT /familia/consentimiento` (la API implementa `POST`).

Contra el contrato **HEAD 1.0.0** (`56abfc2` y árbol vivo): 0 rutas coinciden literalmente excepto `/me`, `/admin/kpis`, `/plan`, `/plan.csv`, `/simulaciones`, `/health`; el resto se renombró al inglés y ni la API ni `web/src` lo siguen. Como `web` genera sus tipos con `pnpm gen:api` desde ese archivo, el frontend del HEAD queda tipado contra rutas que no usa (ver resultado de compose/web).

Rutas que el frontend (rama) consume: `/me`, `/admin/kpis`, `/alertas`, `/capas/estaciones-lluvia`, `/capas/eventos-historicos`, `/config`, `/familia/ficha`, `PUT /familia/consentimiento`, `/indicadores`, `/inmuebles`, `/inmuebles/{id}`, `POST /inmuebles/{id}/simulacion`, `/notificaciones` (GET/POST), `/notificaciones/{id}/aprobar`, `/plan`, `/publico/agregados`, `/visitas`, `/zonas`, `POST /ingestas/{id}/publicar`, `POST /simulaciones`. De ellas **no existen en la API**: `/config`, `/capas/*` (2), `/inmuebles`, `/inmuebles/{id}`, `/inmuebles/{id}/simulacion`, `/publico/agregados`, `/visitas`, `/zonas`, y `PUT /familia/consentimiento` (método distinto) → 10 de 20.

### 3.4 Seguridad rápida (Gate C.7)

- Rutas públicas: solo `GET /api/health` lleva `@AllowAnonymous` (`health.controller.ts:6`). No hay ninguna ruta pública que devuelva datos de hogar ni teléfonos. `/publico/agregados` no existe todavía, así que la vista pública del frontend no tiene backend.
- La tabla `hogar` guarda la fila completa en `datos jsonb` (`001_ediciones.sql:46`), incluido `telefono_enmascarado`; ningún endpoint lo devuelve hoy.
- CORS: lista explícita desde `TRUSTED_ORIGINS` (`main.ts:9-12`), sin comodín. Better Auth: `trustedOrigins` desde env, registro libre deshabilitado, borrado físico bloqueado por hook.
- Secretos por defecto: `auth.ts:15` usa `"dev-only-secret-change-me…"` si falta `BETTER_AUTH_SECRET` fuera de producción; en la imagen `NODE_ENV=production` y compose exige la variable (`:?`), así que no arranca sin ella. `.env.example` trae `cambia-esto` como valor, que compose acepta sin validar longitud.
- MSW: `web/main.tsx` solo carga `./mocks/browser` si `import.meta.env.VITE_USE_MOCKS === 'true'` (comparación estática, eliminable en build); el Dockerfile no pasa esa variable y `.dockerignore` excluye `.env`. Pero `web/public/mockServiceWorker.js` se copia siempre a `dist/` (Vite copia `public/`). No se pudo inspeccionar `dist/` (build no completado): conclusión por análisis estático.

## 4. Hallazgos

| # | Severidad | Hallazgo | Ubicación |
|---|---|---|---|
| QA-01 | **BLOCKER** | `tsc` falla (TS2345 ×2): `const opciones = { columns: true, … }` se ensancha a `boolean` y `csv-parse` 7 exige el literal `true`. El `RUN npx tsc -p .` del Dockerfile de la API sale con código 2 → la imagen de la API no se construye. | `api/src/alertas/alertas.controller.ts:28-31`; `api/Dockerfile:9` |
| QA-02 | **BLOCKER** | nginx elimina el prefijo `/api/` (`location /api/ { proxy_pass http://api:3000/; }`), pero todos los controladores y Better Auth viven bajo `/api/...`. Vía frontend, `/api/health` llega a la API como `/health`. Comprobado por lectura de configuración (semántica documentada de `proxy_pass` con URI); no se pudo comprobar en ejecución porque compose no llegó a levantar. | `web/nginx.conf:8-9` |
| QA-03 | **BLOCKER** | No existe la tabla `resultado_riesgo` (no hay migración `002_*`) ni código que la llene al publicar; plan, simulación, indicadores y ficha de familia dependen de ella y responden error en ejecución real. | `api/sql/` (falta `002_*`); `api/src/plan/pg-riesgo.adapter.ts:71-78`; `api/src/familia/familia.service.ts:89`; `api/src/ingestas/ingestas.service.ts:105` |
| QA-04 | **CRITICAL** | El contrato del HEAD (`openapi.yaml` 1.0.0) renombró las rutas al inglés; la API y el frontend siguen en español. El contrato ya no describe el sistema y `web` genera sus tipos desde él. | `docs/contracts/openapi.yaml` (HEAD `56abfc2`) vs `api/src/**/*.controller.ts`, `web/src/**` |
| QA-05 | **CRITICAL** | 10 de las 20 llamadas del frontend apuntan a rutas inexistentes en la API (`/inmuebles`, `/inmuebles/{id}`, `/inmuebles/{id}/simulacion`, `/zonas`, `/publico/agregados`, `/config`, `/capas/*`, `/visitas`) → mapa, territorio, vista pública y simulación por inmueble no funcionan con backend real. | `web/src/features/**`; `api/src/` |
| QA-06 | **HIGH** | F-03: el motor rechaza `"Sin dato"` del pipeline (`Unknown condition`). La regresión lo esconde porque su fixture imputa con la moda desde el CSV crudo. | `api/src/risk/risk-profile.ts:137-138`; `api/src/risk/risk-engine.ts:51`; `api/test/risk/sample-fixture.py:14` |
| QA-07 | **HIGH** | F-01: el recorte a 100 + desempate por id desordena el top: el mayor riesgo real (INM-00352) queda 6.º. | `api/src/risk/risk-engine.ts:94,107` |
| QA-08 | **HIGH** | F-02: what-if sobre inmuebles saturados muestra 0 de reducción (6 de 7 con `coef_VF=0.9`). | `api/src/risk/risk-engine.ts:114` |
| QA-09 | **HIGH** | Ficha de familia inalcanzable: no hay endpoints de invitación/registro, y el frontend usa `PUT /familia/consentimiento` mientras la API expone `POST`. | `api/src/familia/familia.controller.ts:16`; `web/src/features/familia/FamiliaPage.tsx:21` |
| QA-10 | **HIGH** | El `openapi.yaml` local (0.4.0, 13:00) es YAML/OpenAPI inválido (comas dentro de mapeos de flujo en `tags`). Corregido en HEAD, pero señala que no hay validación del contrato en CI. | `docs/contracts/openapi.yaml:13-15` (versión local) |
| QA-11 | **HIGH** | CI solo cubre `web/`; no hay jobs para `api` (tsc, vitest), pipeline (pytest), regresión de riesgo ni `docker compose build`. QA-01 habría fallado en CI. Además `.github/` no estaba versionado hasta `56abfc2`. | `.github/workflows/web-ci.yml` |
| QA-12 | MEDIUM | `container_name` fijos (`territorio-postgres`, `territorio-api`, `territorio-web`) e `image:` fijos: dos proyectos compose no pueden convivir y los builds se pisan las etiquetas. | `docker-compose.yml:7,27,50` |
| QA-13 | MEDIUM | Las 39 pruebas de la API usan un `RiesgoPort` falso; no hay ninguna prueba de integración con Postgres, auth o el motor real. | `api/test/plan/*` |
| QA-14 | MEDIUM | El pipeline descarta en silencio los hogares cuyo `id_inmueble` no existe (no queda en `pasos`). Con el sample son 0, pero rompe la regla "nada se descarta en silencio". | `api/pipeline/src/territorio/pipeline/clean.py:147` |
| QA-15 | MEDIUM | El rol `campo` ve el plan de todas las zonas (TODO declarado). | `api/src/plan/plan.controller.ts:11-12` |
| QA-16 | LOW | `mockServiceWorker.js` se publica en `dist/` del build de producción aunque MSW no se active. | `web/public/mockServiceWorker.js` |
| QA-17 | LOW | `hogares_limpios.csv` y `hogar.datos` arrastran `telefono_enmascarado`; conviene excluirlo de todo lo que no sea el módulo de notificaciones. | `clean.py:177`; `api/src/ingestas/ingestas.service.ts:65` |
| QA-18 | LOW | Un mismo planificador puede crear y aprobar una notificación (no hay doble control). | `api/src/notificaciones/notificaciones.controller.ts:13-29` |
| QA-19 | LOW | La auditoría cita INM-00084 como ejemplo de F-02 con raw 1,10×p99; el valor real es 1,005×p99 y sí baja (100→92,1). El hallazgo es válido, el ejemplo no. | `AUDITORIA-RISK-ENGINE.md` (F-02) |
| QA-20 | SUGGESTION | Fijar la verificación de cifras del reto en un job de CI que corra pipeline + fixture desde la salida del pipeline + regresión de riesgo, en vez del fixture con moda. | — |

## 5. Comandos para reproducir

Variables: `Q` = directorio temporal de QA, `SMP` = carpeta del sample, `R` = raíz del repo. En Git Bash exportar `MSYS_NO_PATHCONV=1` antes de `docker run`.

```bash
# Instantáneas (fuera del repo)
tar --exclude=node_modules --exclude=dist --exclude=.git -cf - api web docs docker-compose.yml | tar -xf - -C $Q/snap
git archive origin/claude/project-thread-9bz05l | tar -xf - -C $Q/branch
git archive 56abfc2 | tar -xf - -C $Q/dev

# Gate A: API
docker run --rm -v "$Q/snap:/snap:ro" -w /work node:22-bookworm-slim bash -c \
  'cp -r /snap/api /work/api && cd /work/api && npm ci && npx tsc -p . --noEmit; npm test; npm run build'

# Gate A: web (local y rama); necesita docs/contracts al lado
docker run --rm -v "$Q/branch:/src:ro" -w /work node:22-bookworm-slim bash -c \
  'cp -r /src/web /work/web && mkdir -p /work/docs && cp -r /src/docs/contracts /work/docs/ && cd /work/web &&
   corepack enable && pnpm install --frozen-lockfile && pnpm typecheck; pnpm lint; pnpm test; pnpm build; ls dist'

# Gate A: OpenAPI
python -m pip install openapi-spec-validator
python -c "import yaml,sys;from openapi_spec_validator import validate;validate(yaml.safe_load(open(sys.argv[1],encoding='utf-8')))" docs/contracts/openapi.yaml

# Gate B: pipeline
python -m venv $Q/venv && $Q/venv/Scripts/python -m pip install pandas geopandas shapely pytest
PYTHONPATH=api/pipeline/src $Q/venv/Scripts/python -m territorio.pipeline $SMP --out $Q/out
TP_SAMPLE_DIR=$SMP PYTHONPATH=api/pipeline/src $Q/venv/Scripts/python -m pytest -q api/pipeline/tests

# Gate B: riesgo (fixture del commit + fixture desde la salida del pipeline)
python -I api/test/risk/sample-fixture.py $SMP $Q/fixture/fixture.json
docker run --rm -v "$Q/dev/api:/src:ro" -v "$Q/fixture:/fixture:ro" -w /work node:22-bookworm-slim bash -c \
  'cp -r /src/src/risk risk && cp -r /src/test/risk test && npm i typescript@5.9.3 @types/node@22 &&
   npx tsc --outDir js --module commonjs --target es2022 --strict --skipLibCheck --types node risk/*.ts &&
   node test/risk-regression.cjs js/risk-engine.js /fixture/fixture.json &&
   node /fixture/probe.cjs js/risk-engine.js /fixture/fixture.json /fixture/fixture_pipeline.json'

# Gate C/F: compose (puertos 3920/3921, env temporal con valores aleatorios)
docker compose -p previa-qa --env-file $Q/.env.qa -f $R/docker-compose.yml build
docker compose -p previa-qa --env-file $Q/.env.qa -f $R/docker-compose.yml up -d
curl -s -o /dev/null -w '%{http_code}' http://localhost:3920/api/health
curl -s -o /dev/null -w '%{http_code}' http://localhost:3921/api/health
docker compose -p previa-qa --env-file $Q/.env.qa -f $R/docker-compose.yml down -v
```

Los scripts auxiliares (`verify_out.py`, `fixture_from_pipeline.py`, `probe.cjs`) quedaron en el directorio temporal de QA, no en el repo.
