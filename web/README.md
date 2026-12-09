# PrevIA · Frontend (web)

React 19 + TypeScript estricto + Vite + Ant Design 6. Decisiones y design system: `docs/sdd/29-frontend-arquitectura.md`. UX: `docs/sdd/28-ux-ui-decisiones.md`. Roles: `docs/sdd/27-roles-vistas-rbac.md`.

```bash
pnpm install --frozen-lockfile
pnpm dev                     # API real vía proxy /api → API_PROXY_TARGET (por defecto :3000)
VITE_USE_MOCKS=true pnpm dev # sin backend: MSW con fixtures derivadas del sample
```

Usuarios del modo mock (contraseña `demo-password`): `admin@`, `planificador@`, `campo@`, `familia@` + `demo.test`.

| Script                                               | Qué hace                                                                                                            |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `pnpm gen:api`                                       | Genera `src/shared/api/schema.d.ts` desde `../docs/contracts/openapi.yaml` (fuente de verdad HTTP; no se versiona). |
| `pnpm typecheck` · `pnpm lint` · `pnpm format:check` | Calidad estática.                                                                                                   |
| `pnpm test`                                          | Vitest + Testing Library + MSW + axe-core.                                                                          |
| `pnpm test:e2e`                                      | Playwright (flujos críticos, mocks). Con Chromium ya instalado: `PW_CHROMIUM_PATH=…`.                               |
| `pnpm build`                                         | Producción (sin MSW ni fixtures en el bundle).                                                                      |
| `pnpm gen:fixtures`                                  | Regenera `src/mocks/data` desde `scripts/sample` (requiere Python y pandas).                                        |

## Reglas

- El navegador **no calcula riesgo**; presenta lo que devuelve el backend. Las fixtures usan `methodId = FIXTURE-OFICIAL-1` y se rotulan «Fixture de desarrollo».
- Sin DTOs manuales: tipos desde OpenAPI. Sin llamadas HTTP en componentes de presentación (hooks en `features/*/queries`).
- Zustand solo para estado de UI; el server state es de TanStack Query.
- Autorización real en el backend; guardas y menús son complemento.
- Entorno: `.env.example`. Las variables se validan con zod al arrancar.
