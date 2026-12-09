# REPORTE 360 · Estado del proyecto Territorio Previene (PrevIA)

**Fecha:** 2026-12-09 · **Alcance:** hackatón Territorios Inteligentes, reto Prevención del Riesgo.
**Modo:** solo lectura. No se editó código ni documentos; este archivo es lo único que se creó.

## 0. Cómo se hizo este reporte (y qué no se pudo hacer)

Leí el SDD (24 manda, 27 roles, 28 UX), `DECISIONS.md`, `BACKLOG.md`, `CHECKLIST.md`, `BOARD.md`, los logs de agentes, `openapi.yaml`, y el código real de la carpeta local de Susie (`api/`, `api/pipeline/`). Luego lo contrasté con lo que dicen los documentos.

Pruebas que **sí corrí** (sobre una copia del código en un contenedor, con el sample del reto):

| Prueba | Resultado |
|---|---|
| Pipeline Python: `TP_SAMPLE_DIR=<sample> pytest` | **3 de 3 pasan.** El embudo 915→910, 5 duplicados, 3 coordenadas, 6 barrios, 37 vacíos y 41 construcciones 2026 (30 sin visita) se reproduce. |
| API: `tsc --noEmit` | **Compila sin errores** (tras `npm install`; ver hallazgo H-1 sobre `npm ci`). |
| Motor del plan: `vitest run` (`api/test/plan`) | **37 de 38 pasan.** Falla una (ver H-4). Es trabajo en curso de `claude-plan`, que seguía escribiendo archivos mientras yo leía. |

Lo que **no** pude correr: `smoke-rbac.sh` y `smoke-ingestas.sh` (piden API + PostgreSQL), y Docker Compose (no hay Docker aquí ni en el equipo de Susie, según el propio CHECKLIST). Todo lo que dice «verificado» para RBAC, ingestas, publicar y restaurar viene de los logs de `claude-backend`; **no lo reproduje**.

Dos cosas que conviene saber antes de leer:
- La carpeta **de proyecto** en Claude (`/mnt/project-files`) está **desactualizada**: tiene `api-t00/` y `sdd-oficial/` viejos, sin `api/src/plan/` ni `claude-plan.md`, pero con `28-ux-ui-decisiones.md` y `AUDITORIA-SDD.md` que **no** están en la carpeta local. La fuente de verdad que usé para el código es la carpeta local.
- El repositorio de GitHub `manulzweb/territorio-previene` está **vacío** y la rama local `main` no tiene ningún commit.

## 1. Resumen ejecutivo

- **Lo que existe y funciona (backend):** autenticación con 5 roles, carga de ediciones de datos con reporte de calidad, publicar/rechazar/restaurar con auditoría, KPIs básicos, y el Data Quality Pipeline verificado contra el sample. A esto se suma un **motor de plan por zona** (reglas, simulación antes/después, costeo) con 37 pruebas verdes.
- **Lo que no existe:** el **Risk Engine** (T04/T05), el **frontend** (la carpeta `frontend/` solo contiene un `.env`), la vista pública agregada, las notificaciones, y cualquier bonus funcionando.
- **El cuello de botella es uno solo: el Risk Engine.** Nadie lo ha empezado (`codex-risk.md` está vacío y no hay `api/src/risk/`). Sin él no hay puntaje, ni `resultados_riesgo.csv`, ni mapa coloreado, ni lista priorizada, ni plan real (el plan responde 503 mientras no haya `resultado_riesgo`), ni simulación what-if. Es el 25 % de «uso de datos» y casi todo el 25 % de «impacto».
- **Estimación de dónde estamos:** el backlog P0 tiene 17 tareas. Hechas y verificadas: 4 (T00, T01, T02, T03). En código pero sin integrarse ni poder probarse de punta a punta: 1 (T06). Sin empezar: todo el resto, incluido todo lo visible en la demo.
- **Riesgo de calendario:** hoy, un jurado no vería nada en pantalla. La ruta crítica restante es Risk Engine → API de lectura → mapa/lista/ficha → plan en UI → bonus → Docker → pitch. Hay que priorizar sin dudar (ver §9).

## 2. Estado por frente

Leyenda: ✅ hecho y verificado · 🟡 parcial · 🔴 no existe · ⚪ no aplica.

| Frente | Estado | Qué hay (con evidencia) | Qué falta |
|---|---|---|---|
| **Datos (limpieza)** | ✅ | `api/pipeline/src/territorio/pipeline/clean.py`; 3 pruebas pasan contra el sample real (corrí yo). Reporte con banderas por registro. | Nada crítico. Las 41 construcciones 2026 tienen bandera, falta la **lista** (T20). |
| **Riesgo (T04, T05, T06b, T08)** | 🔴 | Solo existe la especificación (`09-risk-engine.md`) y un prompt para Codex. `codex-risk.md` vacío; sin `api/src/risk/`; sin `sql/002_riesgo.sql`. | Todo: fórmula OFICIAL-1, calibración de w1/w2/R_ref y cortes, tabla `resultado_riesgo`, explicación por variable, `resultados_riesgo.csv`, what-if, endpoints de lectura. |
| **Plan por zona (T06/T07)** | 🟡 | `api/src/plan/` (~1.100 líneas): reglas R1–R4 con los umbrales del doc 10, simulación antes/después, índice de prioridad, meta de reducción, costeo, `GET /api/plan`, `/plan/resumen`, `/plan.csv`, `/plan/:idZona`, `POST /api/simulaciones`. 37/38 pruebas verdes. Registrado como «EN CURSO» en `BOARD.md`. | No se puede ejecutar de punta a punta: depende de la tabla `resultado_riesgo`. La salida real contra el sample no existe. Falta una prueba corregida (H-4) y no hay README ni cierre en `claude-plan.md`. |
| **Ingesta / admin (T03, T12b)** | 🟡 | Backend completo según el log (subir, reporte, errores, publicar, rechazar, restaurar, KPIs, auditoría, `APP_MODE`). Código revisado y consistente con D-029/D-030/D-031. | No reproducido por mí (requiere Postgres). Falta toda la vista React. El **hook «calcular riesgo al publicar»** está bloqueado esperando el Risk Engine. |
| **Auth / RBAC (T00)** | 🟡 | Better Auth con plugin `admin`, `roles.ts` con 4 roles de usuario (+ visitante anónimo), sin registro libre, sin borrado físico. | Faltan: usuarios y desactivación (endpoints `/usuarios`), asignación de zona a campo, invitación de familia con UUID v7 y QR, vista pública. `campo` hoy lee **todo** el plan (hay un TODO en `plan.controller.ts`). |
| **Frontend (T09–T12b, T15)** | 🔴 | `frontend/` contiene únicamente un `.env`. `BOARD.md` lo marca «EN CURSO (otro hilo)», pero no hay ni un archivo de código. | Todo: mapa, lista, ficha, plan, dashboard admin, vista pública, campo móvil, ficha familiar. Las decisiones de diseño (doc 28) sí están hechas. |
| **Infra / Docker** | 🟡 | `docker-compose.yml` (Postgres 16 + API) y `api/Dockerfile` (Node 22 + Python con pandas/geopandas). Nunca se probó. | Hay un bloqueo real (H-1) y faltan pasos (H-2). Sin servicio de frontend. |
| **Notificaciones (T16)** | 🔴 | Solo diseño (doc 11, `notification-contracts.md`, D-021/D-025). Nada de código. | `SimulationProvider`, aprobación humana, auditoría; Twilio opcional. |
| **Bonus (T16–T20)** | 🔴 | Ninguno funciona. `costos_referencia.csv` ya se usa en el costeo del plan (avance parcial de T19, sin UI). | Elegir **uno barato** y terminarlo: T20 (lista de construcciones 2026) o T18 (ficha imprimible). |
| **Documentación y entregables** | 🟡 | SDD completo y mayormente alineado al reto oficial; 25 (integración) y 26 (viabilidad) en borrador; 31 decisiones registradas; auditoría hecha. | Exportar el documento de integración a ≤ 3 páginas; actualizar matriz de trazabilidad; arreglar incoherencias de §6; ensayar el pitch. |

## 3. Entregables oficiales

| # | Entregable | Estado | Comentario |
|---|---|---|---|
| 1 | Prototipo funcional | 🟡 → 🔴 en demo | Hay API; no hay interfaz que mostrar. |
| 2 | Modelo de riesgo + `resultados_riesgo.csv` | 🔴 | Solo especificación. |
| 3 | Plan por zona con meta (inmuebles y personas) | 🟡 | Motor y CSV exportable listos en código, sin datos de riesgo reales. |
| 4 | Documento de integración (≤ 3 págs.) | 🟡 | Contenido sólido en `25`; falta exportar y contar páginas. |
| 5 | Pitch 5 + 5 min con demo | 🟡 | Guion en `21`; la demo no existe todavía. |

## 4. Cobertura de los criterios del jurado

La columna «evidencia hoy» es **mi juicio** de cuánto del criterio se puede demostrar con lo que existe ahora, no una nota oficial. La de «alcanzable» supone cumplir el plan de §9.

| Criterio | Peso | Evidencia hoy | Qué la respalda | Qué falta para cubrirla | Alcanzable |
|---|---:|---|---|---|---|
| Impacto y poblaciones vulnerables | 25 | **Baja (~15 %)** | Diseño de indicadores y meta; el motor del plan ya calcula críticos que bajan de nivel y personas. | Risk Engine + panel de indicadores (menores de 5, adultos mayores, discapacidad en crítico, antes/después). | Alta |
| Uso de datos y calidad técnica | 25 | **Media (~50 %)** | Pipeline verificado (3 pruebas), reporte de calidad, imputación marcada (D-020), fórmula explicable especificada, código tipado que compila. | Modelo explicable implementado, explicación por variable, calibración documentada, vista del embudo. | Alta |
| Calidad del plan de prevención | 15 | **Media (~45 %)** | Reglas con umbrales concretos, orden por índice de prioridad, simulación, costeo, 37 pruebas. | Ejecutarlo con riesgo real, mostrarlo en UI, validar umbrales. | Alta |
| Viabilidad para entidad pública | 15 | **Media-alta (~60 %)** | `26-viabilidad.md`: stack libre, costo, equipo, mantenimiento. | Que `docker compose up` arranque de verdad. | Alta |
| Interoperabilidad y escalabilidad | 10 | **Media (~50 %)** | OpenAPI con ~35 rutas, GeoJSON/CSV, doc 25. | Alinear el contrato con lo implementado (hoy solo ~12 de ~35 rutas existen en código). | Alta |
| Privacidad (Ley 1581) | 10 | **Media (~45 %)** | 5 roles con RBAC, soft delete, auditoría, sin hogares en el detalle del admin, datos enmascarados. | Vista pública agregada con supresión de celdas pequeñas; `campo` limitado a su zona; documento 25 coherente con los 5 roles. | Alta |
| Bonus (hasta +5) | 5 | **Nula (0)** | Solo diseño. | Un bonus funcionando. | Media-alta |

Lectura: lo que más pesa (impacto, datos, plan = 65 %) depende del mismo bloqueo, el Risk Engine.

## 5. Riesgos y bloqueos

| ID | Riesgo / bloqueo | Gravedad | Detalle |
|---|---|---|---|
| R-1 | **Risk Engine sin empezar** | Crítica | Tareas T04, T05, T06b, T08 y el hook de publicación dependen de él. `codex-risk.md` está vacío. No sé si el agente Codex llegó a ejecutarse. |
| R-2 | **Frontend inexistente** | Crítica | `BOARD.md` dice «EN CURSO (otro hilo)»; en disco solo hay un `.env`. Si ese hilo existe, su trabajo no está en esta carpeta. |
| R-3 | **Nada versionado** | Alta | Sin commits locales ni remotos. Toda la obra vive solo en una carpeta de OneDrive. Un borrado o conflicto de sincronización lo pierde todo. |
| R-4 | **Docker sin probar y con bloqueo conocido** | Alta | Ver H-1 y H-2. El pitch cita «imagen Docker local» como respaldo. |
| R-5 | **Archivos privados podrían subirse** | Media | `.gitignore` excluye `.env` pero **no** `hackaton/` (contiene imágenes de WhatsApp) ni `nosubir.txt`. Un `git add .` los subiría. No abrí `nosubir.txt` ni `frontend/.env`. |
| R-6 | **Trabajo concurrente de varios agentes** | Media | `claude-plan` modificó `package.json` y escribió pruebas mientras yo leía. Ya hay una prueba que contradice al código (H-4). Sin commits, no hay forma de revertir un cambio. |
| R-7 | **Parámetros sin validar** | Media | Pesos w1/w2, R_ref, cortes de nivel y umbrales del plan son supuestos «provisionales» (D-016, doc 10). El doc 09 cita una distribución ilustrativa (409/314/121/66) que **no verifiqué**. |
| R-8 | **Twilio / notificaciones reales** | Baja | Opcional. Solo se necesita si se quiere el bonus de envío; el modo simulado no depende de credenciales. |

## 6. Incoherencias entre documentos y código

| ID | Hallazgo | Evidencia | Acción sugerida |
|---|---|---|---|
| H-1 | **`package.json` y `package-lock.json` no coinciden.** `npm ci` falla («Missing: vitest@3.2.7 from lock file»). El `Dockerfile` usa `npm ci`, así que **la imagen no construye**. | Reproducido: `npm ci` falla; `npm install` funciona. | Regenerar el lock (`npm install`) y confirmarlo con Susie, dueña de commits. |
| H-2 | **Docker no migra ni crea el admin.** El `CMD` solo arranca la API. Las tablas (`auth:migrate`) y el admin (`seed:admin`) son pasos manuales del README. Un arranque limpio en otra máquina muestra una base vacía. | `api/Dockerfile`, `api/README.md`. | Añadir migración al arranque o un servicio `init` en compose. |
| H-3 | **CHECKLIST desactualizado.** Marca T06 como `[ ] por asignar` y «Plan por zona» sin avance, pero existe `api/src/plan/` con 1.100 líneas y 37 pruebas verdes. El `BOARD` de la carpeta local ya dice «claude-plan EN CURSO» en una fila y «por asignar» en otra (fila duplicada). | `docs/sdd/CHECKLIST.md`, `docs/coordination/BOARD.md`. | Que `claude-plan` cierre su log y marque su casilla; borrar la fila duplicada. |
| H-4 | **Una prueba contradice al código y al doc.** `plan.test.ts:61` espera que un crítico en una zona bajo el 15 % no reciba medida (`[]`), pero el código le asigna `comunicar` (regla R4). El doc 10 dice que *comunicar* aplica a «todos los inmuebles medio/alto/crítico sin medida física», o sea **el código y el doc coinciden y la prueba está mal**. | Corrida de `vitest`: 1 fallo, 37 aciertos. | Corregir la prueba (esperar `["comunicar"]`). |
| H-5 | **El doc 25 habla de roles `admin`, `funcionario` y `publico`**; D-029 y el código usan 5 (`admin`, `planificador`, `campo`, `familia`, `publico`). D-024 (dos roles) sigue como «DECIDED» sin marcarse superada por D-029. | `25-documento-integracion.md` §6, `DECISIONS.md`. | Alinear el doc 25 y marcar D-024 como superada. |
| H-6 | **OpenAPI promete mucho más de lo que hay.** Hay ~35 rutas documentadas; en código existen las de ingestas, `/admin/kpis`, `/plan`, `/simulaciones`, `/me` y `/health`. No existen `/inmuebles`, `/resultados.csv`, `/zonas`, `/indicadores`, `/publico/agregados`, `/usuarios`, `/visitas`, `/familia/ficha`, `/notificaciones`, etc. El código también expone rutas que el contrato no tiene (`/plan/resumen`, `/plan.csv`, `/plan/:idZona`). | `docs/contracts/openapi.yaml` frente a los controladores. | Marcar en el contrato qué está implementado y añadir lo faltante del plan. |
| H-7 | **Enlaces rotos en la carpeta local.** El CHECKLIST enlaza `28-ux-ui-decisiones.md` y la lista de la carpeta de proyecto cita `AUDITORIA-SDD.md`, pero ninguno está en `docs/` local. | `ls docs/sdd` local frente a la carpeta de proyecto. | Copiar los dos archivos a la carpeta local (o confirmar que se borraron a propósito). |
| H-8 | **`campo` ve todo el plan** aunque el diseño dice «solo su zona»; hay un `TODO` en el controlador. Sin asignación de zona implementada, es lo esperado, pero es un hueco de privacidad. | `api/src/plan/plan.controller.ts`. | Implementar `/campo/{id}/zona` y filtrar. |
| H-9 | **El plan «recalcula» el puntaje** y falla con 409 si no reproduce el del Risk Engine (±0.5). Es una buena guarda, pero exige que Codex publique `perfilEdicion(...)` (petición abierta en `BOARD.md`) o el plan seguirá derivando `R_ref` por su cuenta. | `BOARD.md` «Peticiones entre agentes». | Cerrar el contrato con el dueño del Risk Engine antes de que implemente. |
| H-10 | **Documentos antiguos aún en el repo** (`docs/research/*`, `_previo-2026-12-09/`, `02-research`, `08-geospatial` con CRS 9377, `15-testing`, `16-deployment`) describen datos reales de Barranquilla, ya eliminados por D-027. | `AUDITORIA-SDD.md` §5 lista las correcciones; solo parte está hecha. | Marcarlos como históricos para no confundir al jurado ni a otro agente. |

## 7. Qué necesita Susie (no lo puede hacer un agente)

1. **Decidir el commit y el primer push.** Ningún agente lo hace sin su orden (`BOARD.md`, regla 5). Antes: añadir `hackaton/` y `nosubir.txt` al `.gitignore` (R-5).
2. **Aprobar pesos y cortes de OFICIAL-1** tras la calibración (pendiente D-016), y los umbrales del plan.
3. **Probar Docker Compose** en una máquina con Docker, una vez corregidos H-1 y H-2.
4. **Aclarar el frontend:** ¿existe otro hilo/agente con código en otra ruta? ¿Quién lo hace?
5. **Lanzar o confirmar a Codex** (o a quien implemente T04): el prompt está listo en `PROMPT-codex-risk-engine.md`.
6. **Decidir si hay Twilio real** con números propios, o solo simulación (recomendado: solo simulación).
7. **Resolver P-08** (información adicional sobre roles), aún abierta en el doc 27.
8. **Confirmar PostGIS o Postgres plano** y la integración Nest–Python (D-028, «PROPOSED»; en la práctica ya se implementó con proceso Python).

## 8. Flujos críticos de la demo

| Flujo | Estado |
|---|---|
| Admin sube el sample → embudo 915→910 → publica → restaura | 🟡 Backend sí (según log); sin vista |
| Planificador abre el mapa, ordena por prioridad y abre un inmueble con su explicación | 🔴 |
| Simulación what-if de un inmueble | 🔴 |
| Plan por zona + antes/después + población vulnerable en crítico | 🟡 Motor listo; sin riesgo ni UI |
| Al menos un bonus funcionando | 🔴 |
| Vista pública con agregados, sin hogares ni ids | 🔴 |
| Arranque limpio con Docker Compose en otra máquina | 🔴 (bloqueado por H-1 y H-2) |

## 9. Próximos pasos priorizados

Orden pensado por peso en el jurado y por dependencias. Los tiempos son los del `BACKLOG.md`, no una estimación nueva.

**Ahora (desbloquea todo)**
1. **T04 Risk Engine OFICIAL-1** (4 h): fórmula, tabla `resultado_riesgo`, explicación por variable, `RiskService.calcularEdicion` y `perfilEdicion`. Cerrar el contrato con `claude-plan` en el mismo paso (H-9).
2. **Hacer commit y push** de lo existente, con `.gitignore` corregido (R-3, R-5). Es lo más barato y elimina el riesgo de perder todo.
3. **Arreglar H-1 y H-2** (lock sincronizado, migración al arrancar). 30 minutos y destraba Docker.

**Siguiente**
4. **T05 Calibración + `resultados_riesgo.csv`** (2 h) y activar el hook de publicar → calcular riesgo.
5. **T08 API de lectura** (inmuebles GeoJSON, ficha, zonas, indicadores) y **T06b what-if** (≈ 7 h entre ambas).
6. **Frontend mínimo de la ruta de demo**, en este orden: mapa + lista + ficha (T09/T10), plan e indicadores (T11), embudo del pipeline (T12). Si el tiempo aprieta, T12b (dashboard admin) y la campo móvil pueden esperar.

**Después**
7. **Un bonus barato**: T20 (lista de construcciones 2026) o T18 (ficha imprimible). Son ~1–2 h y cubren el requisito de «al menos uno funcionando».
8. **Vista pública agregada** (privacidad, 10 %) y limitar `campo` a su zona.
9. **T13 QA E2E, T14 exportar el documento de integración a ≤ 3 páginas**, ensayo del pitch (5 + 5), imagen Docker de respaldo y capturas fechadas.
10. **Limpieza documental:** H-3, H-5, H-6, H-7, H-10.

**Si falta tiempo, recortar en este orden:** notificaciones con Twilio, dashboard admin completo, PWA de campo, ficha de familia con QR, optimización OR-Tools.

## 10. Lo que no sé

- Si existe un hilo o agente de frontend con trabajo en otra ruta (R-2).
- Si Codex se ejecutó alguna vez (R-1).
- Si los smoke tests pasan hoy (no pude levantar Postgres).
- Si la distribución ilustrativa de niveles del doc 09 se reproduce con los datos reales del sample.
