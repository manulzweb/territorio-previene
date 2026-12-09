# PrevIA · Frontend (web)

React 19 + TypeScript estricto + Vite + Tailwind CSS v4 + TanStack Router/Query + Zustand + Zod + openapi-fetch + MapLibre/deck.gl. Roles: `docs/sdd/27-roles-vistas-rbac.md`.

Todas las pantallas leen la API real (motor de riesgo OFICIAL-1 y plan PLAN-1). No hay modo de datos simulados: el navegador no calcula riesgo, solo presenta lo que devuelve el backend.

```bash
pnpm install --frozen-lockfile
pnpm dev        # http://localhost:5173, proxy /api → API_PROXY_TARGET (por defecto http://localhost:3020)
```

Para ver datos hace falta la API con una edición publicada (ver `api/README.md`): migrar, crear usuarios y cargar el sample oficial con `api/scripts/smoke-ingestions.sh`. Con el sample oficial el motor da 910 inmuebles: 408 bajo, 315 medio, 121 alto y 66 crítico.

| Script                                               | Qué hace                                                                                                    |
| ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `pnpm gen:api`                                       | Genera `src/lib/api/schema.d.ts` desde `../docs/contracts/openapi.yaml` (fuente de verdad; no se versiona). |
| `pnpm typecheck` · `pnpm lint` · `pnpm format:check` | Calidad estática.                                                                                           |
| `pnpm test`                                          | Vitest + Testing Library. Reproduce respuestas grabadas del motor real (`src/test/fixtures/`).              |
| `pnpm test:live`                                     | Comprueba la API en vivo: `LIVE_API_URL=http://localhost:3020/api LIVE_EMAIL=… LIVE_PASSWORD=…`.            |
| `pnpm test:e2e`                                      | Playwright. Por defecto con las respuestas grabadas (CI); `E2E_LIVE=1 E2E_BASE_URL=…` contra el stack real. |
| `pnpm build`                                         | Producción.                                                                                                 |

## Estructura

- `src/app/` router, layout (`Shell.tsx`) y menú por rol (`nav.ts`).
- `src/lib/api/` cliente tipado (`client.ts`), queries de TanStack Query (`queries.ts`) y alias de tipos.
- `src/lib/labels.ts` traducciones al español de los enums del contrato (único lugar).
- `src/ui/` primitivas Tailwind (Panel, Button, Stat, Dialog, RiskBadge, estados de carga y error).
- `src/map/` MapLibre + deck.gl: capas, leyenda y control de capas.
- `src/features/*` pantallas: `territory`, `plan`, `communications`, `admin`, `messages`, `sessions`, `field`, `family`, `public`, `auth`.

## Diseño

Tema oscuro sobrio: superficies de bajo croma, bordes finos, un acento cian usado con moderación y los cuatro colores de riesgo como únicos tonos saturados. Tokens en `src/index.css` (`@theme`) y `src/lib/tokens.ts` (para el mapa). El nivel de riesgo nunca se comunica solo con color (texto y forma). Mapa base: teselas OSM invertidas a oscuro (la CSP de nginx solo permite `tile.openstreetmap.org`).

## Reglas

- Sin DTOs manuales: tipos desde OpenAPI. Sin llamadas HTTP en componentes de presentación (queries en `lib/api` o `features/*/queries.ts`).
- Zustand solo para estado de UI; el server state es de TanStack Query.
- Autorización real en el backend; guardas y menús son complemento.
- Entorno: `.env.example`. Las variables se validan con zod al arrancar.
