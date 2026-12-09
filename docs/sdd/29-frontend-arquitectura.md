# 29 · Frontend enterprise: arquitectura, design system y decisiones

**Estado:** vigente desde 2026-12-09 (solicitud de Susie «Frontend enterprise y production-ready»). Complementa, no reemplaza, `13-ux-ui-design-system.md`, `17-mvp-scope.md` y `27-roles-vistas-rbac.md`. La biblioteca de componentes queda resuelta aquí (Ant Design 6); las decisiones UX de detalle viven en `28-ux-ui-decisiones.md` (otro hilo).

## 1. Inspección previa (2026-12-09)
| Elemento | Hallazgo | Consecuencia |
|---|---|---|
| Código frontend existente | **Ninguno** en el repositorio ni en la carpeta compartida (solo `api-t00` y `backend-t02`). | El frontend se construye en `web/`; no hay nada que migrar. |
| Roles (doc 27) | 5 roles: `admin`, `planificador`, `campo`, `familia`, `publico`. La spec pide «tres experiencias» (funcionario de prevención, campo, consulta pública). | **No se elimina admin ni familia.** Funcionario de prevención = `planificador`. Se mantienen 5 app shells. |
| Contrato HTTP | `docs/contracts/openapi.yaml` (v0.2.0) declara rutas y roles, pero la mayoría de respuestas son `description: OK` sin esquema. | El frontend no puede generar tipos útiles → se **extiende el contrato** (v0.3.0, aditivo) con esquemas de respuesta. El backend debe aceptarlos o ajustarlos (ver §6). |
| Backend | `api-t00`: NestJS + Better Auth (`/api/auth/*`, `/api/me`), cookie de sesión, `trustedOrigins` 5173. | Auth por cookie (`credentials: include`), sin tokens en JS. |
| Riesgo | Aún no existe Risk Engine (T04). El navegador **no calcula** riesgo. | Para desarrollo y pruebas, un generador de fixtures (`web/scripts/gen-fixtures.mjs`) aplica OFICIAL-1 al sample **solo en tooling de desarrollo**, y toda salida se rotula «fixture de desarrollo, no oficial». |
| Dependencias redundantes | `deck.gl` (paquete paraguas) arrastra carto, arcgis, google-maps, widgets; `@ant-design/pro-components` declara `antd ^4 \|\| ^5`. | Ver ADR-FE-02 y ADR-FE-03. |

## 2. Registro de decisiones (ADR-FE)
| ID | Decisión | Alternativas | Disparador de revisión |
|---|---|---|---|
| ADR-FE-01 | Stack core: React 19.3, Vite 8, pnpm, **TypeScript 5.9** estricto (`strict`, `noUncheckedIndexedAccess`). | TS 7.0 (latest): `openapi-typescript` exige `typescript ^5.x` y `typescript-eslint` `<6.1`; instalarlo obligaría a ocultar peers. | Cuando ambos declaren soporte de TS ≥ 6. |
| ADR-FE-02 | **No instalar `@ant-design/pro-components` por ahora.** La versión estable 2.8.10 declara `antd ^4 \|\| ^5`; la única línea compatible con antd 6 es `3.1.16-1` (pre-release). Sin `--force`/`--legacy-peer-deps` no se acepta peer inválido ni pre-release en una base «production-ready». | ProTable/ProDescriptions con antd 5 (contradice antd 6); pre-release (riesgo de API). Se cubre con `Table` + `Form` + `Descriptions` de antd 6 y un `PriorityTable` propio delgado (filtros, orden, paginación en servidor). | Publicación de pro-components 3.x estable con peer `antd ^6`. |
| ADR-FE-03 | deck.gl por **paquetes acotados**: `@deck.gl/core`, `@deck.gl/layers`, `@deck.gl/maplibre` (+ `@deck.gl/extensions` si se usa). No el paraguas `deck.gl`. | Paraguas `deck.gl`: arrastra módulos no usados (carto, arcgis, google-maps), contra «no duplicar / solo lo necesario». | Si se necesitan agregaciones (heatmap/hexbin): añadir `@deck.gl/aggregation-layers`. |
| ADR-FE-04 | Mapa: MapLibre GL JS 6 + `react-map-gl/maplibre` como contenedor; deck.gl como overlay **entrelazado** (`MapboxOverlay` de `@deck.gl/maplibre`). Zonas y cauces (pocos polígonos) en capas nativas MapLibre; inmuebles, eventos y escenarios (cientos–miles de puntos con picking) en deck.gl. Sin marcadores HTML. | Todo en deck.gl; todo en MapLibre. | >10.000 inmuebles → teselas vectoriales (ADR-02). |
| ADR-FE-05 | Clustering: **no se activa** con 910 inmuebles (el WebGL los dibuja sin agrupar y el nivel debe verse por punto). `MapShell` expone el punto de extensión; se activará con `supercluster` solo si el volumen lo exige. | Cluster siempre. | >5.000 puntos visibles. |
| ADR-FE-06 | Estado: **TanStack Query = server state**; **Zustand = solo UI** (selección activa, visibilidad de capas, filtros de vista, panel abierto). La selección vive en la URL (search params de TanStack Router) cuando debe ser compartible. Prohibido guardar respuestas de API en Zustand. | Redux, contexto. | — |
| ADR-FE-07 | HTTP: `openapi-typescript` genera `schema.d.ts` desde `docs/contracts/openapi.yaml` (`pnpm gen:api`, enganchado a `predev/prebuild/pretypecheck/pretest`); `openapi-fetch` + `openapi-react-query`. **Sin DTOs manuales.** Los componentes de presentación nunca llaman a la API: consumen hooks de `features/*/queries`. `zod` valida solo lo que OpenAPI no cubre (env, formularios, search params). | Axios + tipos a mano. | — |
| ADR-FE-08 | Estilos: tokens de antd (`ConfigProvider`) + tokens semánticos de dominio (`src/theme`) expuestos como CSS variables; CSS Modules para layout propio. Sin Tailwind, sin overrides contra clases internas `.ant-*`. | CSS-in-JS propio. | — |
| ADR-FE-09 | Rutas: TanStack Router **code-based** con `lazy` por ruta y `beforeLoad` para guardas por rol. Los módulos GIS (maplibre, deck.gl) se cargan por `import()` dinámico y quedan en chunks aparte. | File-based routing con plugin (más tooling). | — |
| ADR-FE-10 | Autorización: la verdad está en el backend; el frontend aplica guardas y oculta navegación **solo como complemento** y muestra `403` si el servidor lo devuelve. La vista pública usa **solo** `/publico/agregados` (sin sesión, sin `id_inmueble`). | — | — |
| ADR-FE-11 | Datos: ningún KPI, puntaje, conteo de personas o meta se escribe en código. Todo viene de la API; en desarrollo/test, de fixtures generadas desde el sample. Cada cifra lleva su procedencia (`DataProvenanceTag`): sintético del reto · dato abierto externo · resultado calculado · escenario proyectado · simulación de notificación. | — | — |
| ADR-FE-12 | Calidad: ESLint **9** (flat; `eslint-plugin-jsx-a11y` aún no declara soporte de ESLint 10, no se fuerza) + typescript-eslint + react-hooks + jsx-a11y; Prettier; Vitest + RTL + MSW; Playwright + `@axe-core/playwright` (axe-core 4); Husky + lint-staged; CI en GitHub Actions. | — | — |
| ADR-FE-13 | Locale `es-CO` en `Intl`/Day.js; antd `es_ES` (antd no trae `es_CO`) con formatos colombianos (separador de miles `.`, decimal `,`, fecha `DD/MM/YYYY`, zona `America/Bogota`). | — | Si antd publica `es_CO`. |

## 3. Versiones verificadas (npm, 2026-12-09)
React 19.3.1 · Vite 8.4.2 · antd 6.7.3 · @ant-design/icons 6.3.4 · @ant-design/charts 2.6.7 · maplibre-gl 6.21.0 (BSD-3) · react-map-gl 8.1.3 · deck.gl 9.4.x (MIT) · @turf/* 7.5.1 · TanStack Router 1.171 / Query 5.108 · zustand 5.1 · zod 4.6 · dayjs 1.11 · openapi-typescript 7.13 · openapi-fetch 0.17 · openapi-react-query 0.5.4 · Vitest 5.1 · RTL 16.3 · Playwright 1.65 · axe-core 4.14 (MPL-2.0, uso solo en pruebas) · MSW 3.0. Licencias: todas MIT/BSD/Apache-2.0 salvo axe-core (MPL-2.0, dependencia de desarrollo, no se distribuye en el bundle).

## 4. Design system
Fuente única: `web/src/theme`. Paleta base: primario `#123B5D`, acción `#1677FF`, fondo `#F5F7FA`, superficie `#FFFFFF`, texto `#1F2937`; riesgo bajo `#389E0D`, medio `#D4B106`, alto `#D46B08`, crítico `#CF1322`. Radio base 6 px. Inter como tipografía. El nivel de riesgo **nunca** se comunica solo con color: etiqueta textual + icono distinto por nivel (`RiskBadge`). Contraste: los colores de riesgo se usan como relleno/borde con texto de contraste calculado (ningún color de riesgo alcanza 4,5:1 como **texto** sobre blanco (medio ≈ 2,1:1); se usan como relleno con texto `#000` (bajo 6,1:1, medio 10,1:1, alto 5,9:1) o blanco (crítico 5,6:1) según corresponda y se verifica con prueba automatizada de contraste, `src/theme/contrast.test.ts`).

## 5. Estructura
```
web/src/
  app/        providers, router, shells por rol, error boundary
  config/     env (zod), formato regional
  theme/      tokens, domain tokens, ConfigProvider theme
  shared/     api (cliente generado), ui (RiskBadge, ProvenanceTag, estados), lib
  features/
    auth/ territorio/ priorizacion/ inmueble/ plan/ simulacion/ indicadores/
    calidad/ campo/ publico/ admin/
    (cada una: components/ hooks/ queries/ mutations/ model/ (transformaciones, zod))
  map/        MapShell, capas, leyenda, tabla alternativa
```

## 6. Contrato (cambios propuestos a `openapi.yaml`, v0.2.0 → v0.3.0)
Cambios **aditivos** (esquemas de respuesta) pedidos por el frontend; requieren aceptación del hilo de backend: `InmuebleCollection`, `InmuebleFicha`, `ZonasCollection`, `Indicadores`, `SimulacionResultado`, `PublicoAgregados`, `AdminKpis`, `Visita`, `CapaEstaciones`, `CapaEventos`, `ErroresIngesta`, `Sesion`. Ver el propio archivo.

## 7. Orden de ejecución
1. Theme global + tokens. 2. App shells por rol + guardas. 3. Vistas P0 (territorio, priorización, ficha/explicación, plan, simulación/meta, indicadores, calidad de datos, pública). 4. Integración con resultados del backend (reemplazar MSW por API real vía proxy). 5. Bonus según disponibilidad (alertas, notificaciones, visitas, ficha familiar).

## 8. Estado de implementación (2026-12-09)
**Hecho y verificado** (typecheck, lint, formato, 22 pruebas Vitest, 5 E2E Playwright, build sin MSW): theme/tokens/ConfigProvider; app shells (staff con Sider colapsable, simple para campo/familia/público, banner de modo); guardas por rol; MapShell con las capas ThreatZone, Waterway, PropertyRisk, RainStation, HistoricalEvent, NewConstruction, Inspection e InterventionScenario (esta última como fábrica lista, sin pantalla que la use todavía); administrador de capas (Tree), leyenda, picking, filtro por viewport, fit bounds y tabla como alternativa accesible; lista priorizada, ficha (Drawer) con componentes, aportes, banderas, naturaleza del dato y what-if; plan; simulación y meta de reducción; indicadores; dashboard admin con embudo de calidad, registros con error y modal de publicación por modo; visitas de campo; mapa público agregado.
**Actualización P0 (auditoría):** meta de reducción en Indicadores, plan por zona completo, Comunicaciones y alertas simuladas (bonus completo) y ficha de familia imprimible con consentimiento. Contrato 0.4.0.
**Pendiente / limitaciones:** QR de invitación, registro de visitas, gestión de usuarios (V14), asignación de zonas (V16) y auditoría (V15): dependen de esquemas de contrato aún inexistentes. La capa InterventionScenario aún no se conecta a la simulación. Clustering no activado (ADR-FE-05). `pro-components` no instalado (ADR-FE-02). Reporte de calidad para `planificador`: el contrato solo expone `/admin/kpis` a admin. PWA de campo (doc 28) pendiente. E2E usan tiles OSM: sin red el mapa base queda vacío pero las capas se dibujan. Las fixtures NO son el motor oficial.
