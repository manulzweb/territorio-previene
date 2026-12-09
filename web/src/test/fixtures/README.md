# Test fixtures

Real responses of the API (risk engine OFICIAL-1, plan PLAN-1) captured on 2026-12-09 from the official
challenge sample (910 properties: 408 low / 315 medium / 121 high / 66 critical). User ids and emails were
replaced with test values. They are used only by Vitest; the application has no mock mode.

Refresh them against a running API (see `web/README.md`) when the engine or the contract changes.
The live suite (`pnpm test:live`) checks the same figures against the running API.
