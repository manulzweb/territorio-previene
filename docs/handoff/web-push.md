# Handoff: Web Push (notificaciones push del navegador)

Branch: `claude/project-thread-1hfhph` (base: `develop`). PR: draft, number below once opened.
Started: 2026-12-10 11:17 AM Bogotá. Estimated finish: 2:00 PM Bogotá.

## Goal
Free browser push (Web Push, VAPID) as a new alert channel `push` next to sms/whatsapp/email,
plus an installable PWA for the family page "Su vivienda".

## Done
- Branch created from latest `develop`. Nothing implemented yet (this file only).

## Pending (in order)
1. Read existing message queue, templates, consent and family page code (api + web). Check open PRs 24, 25, 27 for overlap.
2. API: `web-push` dependency, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` in `.env.example`, script to generate keys (never commit secrets).
3. API: table for push subscriptions per household (endpoint, keys, consent record per channel, Ley 1581), endpoints to subscribe, unsubscribe, send test notification.
4. API: `push` provider in the queue: priority for critical properties, retries, delete subscription on 410/404, delivery status in the queue dashboard; simulation fallback when keys are missing.
5. Web: service worker, PWA manifest, opt-in toggle "Avisarme en este celular" (permission asked only after a click), iOS note (needs install to home screen, iOS 16.4+), test notification button.
6. Admin: offer `push` in "Nuevo envío" and alerts screens.
7. Tests: API tests with mocked `web-push`, e2e for the opt-in flow, README docs. Use Arroyo brand tokens.

## Env vars
`VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (e.g. `mailto:...`).

## How to test
To be filled when implemented.

## Known issues
None yet.
