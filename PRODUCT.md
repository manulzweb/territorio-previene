# Product

<!-- impeccable:product-schema 1 -->

> Draft written during Impeccable setup from the repository docs (README, `docs/sdd/00`, `01`, `05`, `27`). Facts marked _(inferred)_ are pending confirmation by the product owner.

## Platform

web

## Users

- **Prevention planning team (`planificador`)** — primary user. A municipal risk-prevention officer who decides which zones to treat first, with which measure and in what order, and must be able to justify each decision to the competent committee.
- **Field officer (`campo`)** — schedules and records visits (e.g. 2026 constructions without a visit, imputed data, critical properties) within an assigned zone.
- **Household member (`familia`)** — registers with a household invitation link and sees only their own property: risk level and what to do; manages notification consent.
- **Public (`publico`)** — no account; sees only aggregates by zone or neighborhood, never household data.
- **Admin (`admin`)** — uploads, validates and publishes data editions; manages users; watches a platform and data-quality KPI dashboard.

## Product Purpose

PrevIA is a risk-prevention planning tool for the "Territorio Previene" challenge (Hackatón Territorios Inteligentes). It answers: which zones are treated first, with which measure (mitigate, relocate, monitor and control occupation, communicate) and why; and how many critical properties and people would drop a risk level if the plan is executed. Threats: river flooding, landslide and vegetation fire.

Success for the demo (5 min + 5 min Q&A): show the data-quality funnel, open a property and its explanation, show the plan by zone and the before/after simulation with the vulnerable-population indicator, and one working bonus feature.

## Positioning

Every score is explained variable by variable, every plan decision cites the rule that produced it, and data-quality problems are shown with counts instead of being fixed silently. The decision stays with the competent committee; the tool makes it explainable and reproducible (same data + same profile `method_id` = same score, order and explanation).

## Operating Context

- Works on the official synthetic sample: 910 properties, 1,220 households, 4,560 people, 14 zones. All data is synthetic and labeled as such.
- Data editions flow `draft → Python quality pipeline → in review → accepted/rejected → published`; only a published edition feeds risk, map and plan.
- Staff views are map-centric (MapLibre + deck.gl layers) with a prioritized table as the accessible alternative.
- User-facing text is Spanish (Colombia); code is English.

## Capabilities and Constraints

- Stack: React 19 + Vite + TanStack Router/Query + Tailwind (frontend, `web/`); NestJS + Better Auth (API); Python pipeline; PostgreSQL; Docker.
- Risk profile in force: OFICIAL-1 (explainable weighted formula). AI is optional and never feeds the score.
- Privacy (Ley 1581/2012): public views show only zone/neighborhood aggregates; household messages only when `acepta_notificaciones = True`; no real phones or personal data.
- Simulated notifications are labeled «SIMULADO».
- Measure costs and effectiveness are declared assumptions.

## Brand Commitments

- Product name: **PrevIA** (confirmed by the product owner). "Territorio Previene" is the name of the hackathon challenge, used as a subtitle (e.g. "PrevIA · Territorio Previene"). Older names ("Barranquilla Previene", "prevenia") are retired.

## Evidence on Hand

- Official sample data under `web/scripts/sample/` and the challenge summary in `docs/sdd/24-reto-oficial-y-sample.md`.
- No real testimonials, customers, deployments or pricing exist; do not fabricate them.

## Product Principles

1. The official challenge document wins over team assumptions.
2. Explainability: nothing is a black box.
3. Data quality is visible, never silently corrected.
4. Privacy by role: aggregates for the public, minimum data for everyone else.
5. Honesty: synthetic data, assumptions and simulations are always labeled.

## Accessibility & Inclusion

NFR-02: selection, scenario and approval flows completable by keyboard; visible focus; named controls; color always paired with a written class or pattern; usable at 360 px and at 200 % zoom on desktop, with screen reader and reduced motion; normal text contrast ≥ 4.5:1.
