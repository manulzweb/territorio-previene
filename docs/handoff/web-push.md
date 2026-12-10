# Handoff: Web Push (notificaciones push del navegador)

Branch: `claude/project-thread-1hfhph` (base: `develop`). PR: #28 (draft).
Started: 2026-12-10 11:17 AM Bogotá. Estimated finish: 2:00 PM Bogotá.

## Goal
Free browser push (Web Push, VAPID) as a new alert channel `push` next to sms/whatsapp/email,
plus an installable PWA for the family page "Su vivienda".

## Done
- Branch from latest `develop`; PR #28 draft.
- API (in `api/`): `web-push` + `@types/web-push` added; `sql/012_web_push.sql` (push channel in consent/outbound constraints, `push_subscription` table); `src/push/` with vapid.ts, subscription.ts (validation, host allowlist, simulated devices), web-push-sender.ts, push.store.ts, pg-push.store.ts, push.service.ts (deliver, test, 404/410 cleanup), push.provider.ts (PushRoutingProvider wrapping the base provider); `src/messaging/provider-error.ts`; `providers.ts` and `templates/renderer.ts` extended (push channel, renderPush).
- API wiring is complete for family push status, subscribe, unsubscribe and test delivery. The queue routes push through the service and checks consent before sending.
- The web manifest and service worker are in `web/public/manifest.webmanifest` and `web/public/sw.js`.

## Not yet wired (API)
- `push.controller.ts` (GET status, POST subscribe/unsubscribe/test under `/api/family/push`, role family), `push.module.ts` (providers PUSH_STORE, PUSH_SENDER from `vapidFromEnv`, PUSH_VAPID) and import in `messaging.module.ts` to wrap `providerFromEnv` with `PushRoutingProvider`.
- `messages.service.ts`: pass `householdId`, `priority`, `link` to the provider; use `result.simulated ?? provider.simulatedFor?.(channel) ?? provider.simulated`.
- `audience.ts` / `pg-message.store.ts`: `pushDevices` count per household so push candidates need an active device; add `push` to `CHANNELS`.
- `consent.service.ts`: allow `push` in `check` (not in field `record`); `family.service.ts`: include push in profile consents and soft-delete subscriptions on anonymize; `messages.controller.ts` channel list.
- Then run `npm run build` and `npm test` in `api/` (deps already installed with `npm ci`).

## Pending (in order)
1. Read existing message queue, templates, consent and family page code (api + web). Check open PRs 24, 25, 27 for overlap.
2. API: `web-push` dependency, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` in `.env.example`, script to generate keys (never commit secrets).
3. API: table for push subscriptions per household (endpoint, keys, consent record per channel, Ley 1581), endpoints to subscribe, unsubscribe, send test notification.
4. API: `push` provider in the queue: priority for critical properties, retries, delete subscription on 410/404, delivery status in the queue dashboard; simulation fallback when keys are missing.
5. Web: add the opt-in toggle "Avisarme en este celular" and test notification button using the new endpoints. Ask permission only after a click and show the iOS install note (home screen, iOS 16.4+).
6. Admin: offer `push` in "Nuevo envío" and alerts screens.
7. Tests: API tests with mocked `web-push`, e2e for the opt-in flow, README docs. Use Arroyo brand tokens.

## Env vars
`VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (e.g. `mailto:...`).

## How to test
- `cd api && npm run build && npm test -- --run` passes locally. Seven Postgres-dependent tests remain skipped without the configured database.
- Run `pnpm build` and a browser subscription test after installing the web dependencies.

## Known issues
The family opt-in UI and admin push channel still need wiring. Real push delivery requires VAPID keys and a browser subscription.
