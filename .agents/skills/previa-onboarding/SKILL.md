---
name: previa-onboarding
description: Start here before any task in the PrevIA / Territorio Previene repo. Gives the architecture (NestJS API, Python data pipeline, OFICIAL-1 risk engine, React web, Postgres/Redis/BullMQ), how to run and test each part, the git flow, the contract/naming rules and the team's working rules (code in English, talk to Susie in Spanish, ETA in Bogota time).
---

# PrevIA (Territorio Previene) · onboarding

Web tool for risk-prevention planning built for the "Territorio Previene" hackathon challenge
(Hackatón Territorios Inteligentes, reto *Prevención del Riesgo en el Territorio*).
It answers: which zones to attend first, with which measure and why, and how many critical
properties (and people) would drop a level if the plan is executed.
All data is synthetic (official sample: 910 properties, 1,220 households, 4,560 people, 14 zones).

## 1. Non-negotiable rules

1. **All code in English**: identifiers, files, folders, endpoints, API schemas, DB tables and
   columns, enums, tests, logs and commit messages. **UI text stays in Spanish.** SDD docs may
   stay in Spanish.
2. **Talk to Susie (the project owner) in Spanish.**
3. **Every task starts with an estimated finish time in Bogotá time (UTC-5)**, and every progress
   report updates it. Example: "ETA: 9:30 p. m. hora Bogotá".
4. Susie decides commits, pushes and PRs. Don't push, merge or open a PR unless she asks.
5. No real PII or secrets anywhere (docs, screenshots, logs, fixtures, prompts). No real phone
   numbers. Messaging providers are simulated (`sent_simulated`); nothing goes to real people.
6. Soft delete only (users are deactivated with `ban`, D-030). Never physically delete data.
7. Evidence over claims: a task is done when you ran the command and saw it pass. Say so with the
   command and its result. Don't mark something verified that you did not run.
8. The official challenge rules everything: `docs/sdd/24-reto-oficial-y-sample.md` prevails over
   every other SDD document.

## 2. Read first (in this order)

| File | Why |
|---|---|
| `README.md` | Product, architecture (D-026), work order (D-022) |
| `AGENTS.md` | Standing rules for agents (Spanish) |
| `docs/sdd/24-reto-oficial-y-sample.md` | Official challenge, sample figures, jury criteria |
| `docs/coordination/NAMING.md` | Spanish → English name table. **Add a name here before using it** |
| `docs/contracts/openapi.yaml` | API contract v1.x, single source of truth for routes and types |
| `docs/coordination/BOARD.md` | Who owns which paths, open requests between agents |
| `docs/coordination/EXECUTION-BOARD.md`, `QUALITY-GATES.md` | Module status, gates A–F |
| `DECISIONS.md`, `BACKLOG.md`, `docs/sdd/CHECKLIST.md` | Decisions (D-xxx), tasks (T-xx), progress |
| `docs/sdd/27-roles-vistas-rbac.md` | Roles and what each one sees |
| `docs/sdd/09-risk-engine.md`, `docs/coordination/codex-risk.md` | Risk model OFICIAL-1 |

Docs `02-research.md`, `DATA-SOURCES.md` and `docs/research/` are historical (real Barranquilla
data, discarded in D-027). Don't build on them.

## 3. Architecture

```
web/  (React 19 + TS + Vite + Tailwind v4)  --/api-->  nginx  -->  api/ (NestJS 11)
                                                                  |-- Better Auth (/api/auth/*), RBAC
                                                                  |-- risk engine OFICIAL-1, plan PLAN-1
                                                                  |-- BullMQ messaging (Redis)
                                                                  |-- spawns api/pipeline (Python)
                                                                  `-- PostgreSQL 15 (api/sql migrations)
```

- **API (`api/`)**: NestJS + TypeScript. Modules in `api/src/`: `auth`, `users`, `ingestions`,
  `risk`, `plan`, `territory`, `alerts`, `notifications`, `messaging`, `family`, `field`,
  `consent`, `audit`, `reports`, `sessions`, `security`, `common`, `db`. Business routes under
  `/api/*`, auth under `/api/auth/*`. Health: `GET /api/health`.
- **Roles**: `admin`, `planner`, `field` (limited to its zone), `family` (limited to its
  household); `public` is the anonymous visitor (`@AllowAnonymous`, aggregates only).
- **Data editions (T03)**: admin uploads the 3 files → API runs the Python pipeline → edition is
  `in_review` with its quality report → publish / reject / restore. Publishing computes risk
  (`RiskService.computeIngestion`). Only the **published** edition is read by the app.
- **Pipeline (`api/pipeline/`)**: Python 3.11+, pandas/GeoPandas, package `territorio.pipeline`.
  Outputs cleaned properties/households + `quality_report.json` (contract `QualityReport`).
  Input file and column names from the challenge (`inmuebles.csv`, `id_inmueble`…) are **never
  renamed** (NAMING §8).
- **Risk engine OFICIAL-1 (`api/src/risk/`)**: `raw = 100*A*(0.6*VF + 0.4*VS)*E`, scaled by the
  P99 of the published edition; levels low [0,20), medium [20,40), high [40,60),
  critical [60,100]. Deterministic. Imputed values are flagged, never silent. With the official
  sample: 910 properties → 408 low, 315 medium, 121 high, 66 critical. If your change moves these
  numbers, explain why.
- **Messaging (`api/src/messaging/`)**: BullMQ on Redis, one job per household and channel,
  priority by risk level, retries with backoff, rate limit. Consent (Ley 1581) is checked by
  `ConsentService` and again right before sending. MJML email templates
  (`npm run templates:build`).
- **Web (`web/`)**: React 19, TanStack Router/Query, Zustand (UI state only), Zod, openapi-fetch,
  MapLibre + deck.gl. Types are generated from OpenAPI (`pnpm gen:api`), no hand-written DTOs.
  Spanish labels for contract enums live only in `web/src/lib/labels.ts`. Features in
  `web/src/features/*`, UI primitives in `web/src/ui/`, map in `web/src/map/`. Dark theme; risk
  level never conveyed by color alone.
- **DB migrations (`api/sql/NNN_*.sql`)**: applied once, tracked in `schema_migration` with a
  checksum. **Never edit an applied file; add a new numbered one.**

## 4. Run it

Full stack (Docker):
```bash
cp .env.example .env        # fill DB_PASSWORD, BETTER_AUTH_SECRET, REDIS_PASSWORD
docker compose up -d --build   # web on http://localhost:3021 (nginx proxies /api)
```
Postgres, Redis and the API expose no host ports. To debug the API locally, add a
`docker-compose.override.yml` with `ports: ["127.0.0.1:3020:3000"]` on `api`.

API only (see `api/README.md`):
```bash
cd api && npm ci && npm run build
npm run auth:migrate                     # Better Auth + sql/NNN_*.sql
ADMIN_EMAIL=... ADMIN_PASSWORD=... npm run seed:admin
pip install -e ./pipeline                # or set PIPELINE_PYTHON / PIPELINE_SRC
npm start                                # http://localhost:3000/api/health
```

Web only (see `web/README.md`):
```bash
cd web && pnpm install --frozen-lockfile
pnpm dev     # http://localhost:5173, proxies /api to API_PROXY_TARGET (default http://localhost:3020)
```

## 5. Test it (quality gates)

| Area | Command |
|---|---|
| API | `cd api && npm ci && npx tsc --noEmit && npm test && npm run build` |
| API smoke | `bash scripts/smoke-rbac.sh`, `SAMPLE_DIR=... bash scripts/smoke-ingestions.sh` |
| Messaging with real infra | `MESSAGE_PG_URL=... MESSAGE_REDIS_URL=redis://... npx vitest run test/messaging` |
| Pipeline | `cd api/pipeline && pip install -e ".[dev]" && TP_SAMPLE_DIR=<sample> pytest` |
| Web | `cd web && pnpm typecheck && pnpm lint && pnpm format:check && pnpm test && pnpm build` |
| Web E2E | `pnpm test:e2e` (recorded responses); `E2E_LIVE=1 E2E_BASE_URL=...` against the real stack |
| Web vs live API | `LIVE_API_URL=... LIVE_EMAIL=... LIVE_PASSWORD=... pnpm test:live` |

CI (`.github/workflows/web-ci.yml`) runs the web gate on changes under `web/` or the OpenAPI file.
While fixing a failure, re-run only what failed.

## 6. Git flow

- `main` = stable, `develop` = integration. Work on a branch from `develop`
  (`feature/<short-english-name>`, e.g. `feature/risk-engine-v1.1`) and open the PR to `develop`.
- Commit messages in English, imperative, small and focused.
- Before pushing: `git fetch origin develop` and merge it into your branch; run the gates for the
  areas you touched.
- Don't rewrite history on shared branches. Don't push to `main` or `develop` directly.

## 7. Contract and naming workflow

1. If your change alters an interface another part consumes, update
   `docs/contracts/openapi.yaml` **first** (append, don't reorder), then implement.
2. New name? Pick it with NAMING.md conventions (routes plural kebab-case, JSON camelCase, enum
   values snake_case, SQL snake_case singular tables, error codes UPPER_SNAKE_CASE with Spanish
   `message`) and append it to `NAMING.md`.
3. Web: run `pnpm gen:api` after any contract change; fix types, don't cast around them.
4. Shared files (`api/package.json`, `api/src/app.module.ts`, `openapi.yaml`): minimal, append-only
   edits, noted in your log.

## 8. Coordination with other agents

Several agents (Claude and Codex) work in parallel. Coordinate through
`docs/coordination/*.md`:
1. Before starting: find the task in `BACKLOG.md`, check `BOARD.md`, register your row
   (`EN CURSO`, files, blockers). Only write in paths you own; request others' files under
   *Peticiones*.
2. When done: move the row to `HECHO`, tick `docs/sdd/CHECKLIST.md` only if you ran it (link the
   test), and log in `docs/coordination/<your-agent>.md`: what you did, contracts touched, how to
   test it, what is still open.
3. Nobody approves their own work: ask for a cross review.

## 9. First message to Susie

When you start a task, reply in Spanish with: what you understood, the plan in 2–4 steps, and
`ETA: <hora> hora Bogotá`. Update the ETA in every progress report.
