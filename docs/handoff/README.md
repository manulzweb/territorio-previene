# Handoff: integración de PRs en develop

Última actualización: 2026-12-10, 11:30 AM hora de Bogotá. Trabajo detenido a pedido de Susie; este es el estado exacto. Todo lo hecho está en GitHub.

## Cómo correr y verificar
- Demo completa con Docker: `./scripts/demo.sh` (PostgreSQL, Redis, API y web en http://localhost:3021; administrador `admin@demo.test`, la clave está en `scripts/export-deliverables.py` y `compose.demo.yaml`). Los secretos se generan en `.env.demo.local`.
- Sin Docker: PostgreSQL 15+ y Redis locales, `cd api && npm ci && npm run build`, variables `DATABASE_URL`, `REDIS_URL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `TRUSTED_ORIGINS`, `APP_MODE=simulation`, `NOTIFICATION_PROVIDER=simulation`, `PIPELINE_PYTHON` y `PIPELINE_SRC` (entorno Python con `api/pipeline/requirements.lock`), luego `node dist/scripts/migrate.js`, `node dist/scripts/seed-demo.js` (con `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `DEMO_SAMPLE_DIR=data/official-sample`) y `node dist/src/main.js`.
- Web: `cd web && pnpm install --frozen-lockfile && pnpm typecheck && pnpm lint && pnpm format:check && pnpm test && pnpm build && pnpm test:e2e`. Si Playwright no encuentra el navegador, define `PW_CHROMIUM_PATH`.
- API: `cd api && npx vitest run`.
- Regenerar los CSV de entrega tras cambiar el motor: `python3 scripts/export-deliverables.py` con la demo arriba, y actualizar la cifra del escenario base en `deliverables/README.md`.

## Mapa de PRs
Método de fusión: commit de merge (igual que los PRs 1 a 15). Cada PR se actualizó con develop, se corrieron typecheck, lint, formato, pruebas unitarias y e2e (incluida accesibilidad), y se esperó CI verde antes de fusionar.

| PR | Qué hace | Zonas que toca | Estado | Cruces y cómo se resolvieron |
|---|---|---|---|---|
| 16 | Recalibra el riesgo de inmuebles y compara mitigar contra reubicar por zona | `api/src/risk`, `api/src/plan`, `PlanPage`, contrato OpenAPI | Fusionado | Sin conflicto. Cambia la distribución a 126/312/258/214 (bajo/medio/alto/crítico). |
| 17 | Paquete de entrega: `demo.sh`, CSV, PDF de integración | `scripts/`, `deliverables/`, Docker, `data/` | Fusionado | Conflicto de documentación en `NAMING.md` (se conservaron ambos bloques). CSV regenerados con el motor de 16: escenario base 89 → 0 críticos, 539 personas salen del nivel crítico. |
| 18 | Mejoras de UX: simulación automática, menú por tareas, estados de familia y campo | `web/src/features/*`, `nav.ts`, `family.service.ts` | Fusionado | Sin conflicto con 16/17. |
| 19 | Familia y público en lenguaje simple, mapa 3D público, arreglo del mapa base | `web/src/features/family`, `public`, `map` | Fusionado | Sin conflicto con 18. |
| 20 | Simplifica pantallas de admin, plan y campo | 63 archivos de `web/` | Fusionado | Sin conflicto de texto con 19; revisado con e2e. |
| 21 | Pantalla de usuarios y envío de mensajes por la cola | `web/src/features/users`, `messages`, `communications`, `nav.ts` | Fusionado | Conflictos en `nav.ts`, `CommunicationsPage`, `MessagesPage`: se conservó el lenguaje simple y los grupos de menú de 18/20 y se añadieron los botones de envío y el ítem Usuarios (grupo Control). |
| 22 | Sistema de marca Arroyo: tokens, logo, fuentes, shell | `web/src/theme`, `app/Shell`, `docs/design/BRAND.md` | Fusionado | Sin conflicto de texto. Arreglo extra: el encabezado claro de familia y público usa `Brand tone="dark"` (contraste AA). |
| 23 | Marca aplicada a gráficos, insignias, estados y PDF de reportes | gráficos, `zone-report.pdf.ts` | Fusionado | Sin conflicto. |
| 24 | QR: invitaciones familiares, etiquetas de inmueble, QR en reportes | `web/src/features/qr`, `zone-report.pdf.ts`, `api` | Fusionado | Conflicto en `zone-report.pdf.ts` contra la ola de marca de 23: se conservaron la ola y el QR; se quitó el sol dorado (el QR ocupa esa esquina). Colores de QR y chips migrados a la paleta Arroyo. |
| 25 | Mapa 3D con Babylon.js, columnas de riesgo, plan y recorrido | `web/src/map3d`, `map/MapView`, `TerritoryPage` | Abierto, CI verde, listo para fusionar (se detuvo a pedido de Susie) | Conflicto en `MapView.tsx` y `baseStyle.ts` contra el arreglo de mapa base de 19: queda una sola cadena de mapas base (`basemap.ts`, con aviso) con la pintura más clara de 19, y se conserva `pitch` de 19. Colores migrados a la marca. |
| 26 | Quita OFICIAL-1 del subtítulo del plan | `PlanPage` | Fusionado | Sin conflicto. |
| 27 | Verificación de teléfono familiar, SMS, WhatsApp y correo reales | 50 archivos, `web/features/family`, `messages`, api | Abierto (hilo Twilio) | Pendiente: actualizar con develop y revisar `FamilyShell`, `PublicPage`, `MessagesPage`, `nav.ts`. No usa colores fijos. |
| 28 | Web Push y PWA | 1 archivo, borrador | Abierto (hilo Web Push) | Borrador, sin conflicto hoy. |

## Frontend viejo y nuevo
- El frontend vigente es `web/` del repositorio: React + Ant Design con los tokens de la marca Arroyo (`web/src/theme`). No hay `frontend-t03` en el repositorio; esa carpeta y `frontend-tailwind` en los archivos del proyecto son capturas y diseños anteriores (referencia, no código a migrar).
- Lo que se construyó con colores del tema anterior ya se migró: pantallas de QR (24) y mapa 3D (25). Quedan colores propios en `web/src/map/palette.ts` y `layers.tsx` (paleta de amenaza del mapa, a propósito distinta de la marca) y en el mapa base.
- Regla para ramas nuevas: usar `web/src/theme/tokens.ts` o las variables `--civic-*`; no escribir hexadecimales en CSS.

## Estado de ramas
- `develop`: contiene los PRs 16 a 24 y 26; el 25 está listo y sin fusionar. `main`: aún en el estado del PR 12. Cuando develop esté verde, `main` se actualiza por fast-forward, sin force-push.
- No se borraron ramas fusionadas: la API de GitHub rechazó escrituras de borrado antes. Borrarlas desde GitHub si se desea (Settings → Branches o el botón de cada PR).

## Pendiente y pasos siguientes
1. Fusionar 25 (rama actualizada con develop, CI verde: `PUT /pulls/25/merge` con merge commit).
2. Pedir al hilo de Twilio (27) que actualice su rama con develop y resolver los cruces de familia/mensajes; luego fusionar. Después, 28 cuando salga de borrador.
3. En develop: pruebas completas de API (`npx vitest run`) y de web, y `./scripts/demo.sh` con Docker.
4. `main` = develop por fast-forward.
5. Si se vuelve a cambiar el motor de riesgo, regenerar `deliverables/`.

## Problemas conocidos
- Los mosaicos de OpenStreetMap y OpenFreeMap pueden no cargarse en redes restringidas; el mapa muestra solo las capas y un aviso.
- El e2e usa respuestas grabadas; la cifra 66 → 4 aparece en fixtures y documentos históricos de coordinación, no refleja el motor actual (89 → 0 en el plan base).
- `demo.sh` necesita Docker con acceso a Docker Hub; con límite de descargas (HTTP 429) falla al bajar `postgres` y `redis`.
