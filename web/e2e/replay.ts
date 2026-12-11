import { test as base, type Page } from '@playwright/test';
import { createReplayState, replay, type ReplayState } from '../src/test/replay';

/**
 * Without E2E_LIVE the specs replay the recorded engine responses (CI has no database or sample).
 * With E2E_LIVE=1 they run against the real stack at E2E_BASE_URL (API + Postgres + official sample).
 */
export const LIVE = process.env.E2E_LIVE === '1';

async function installReplay(page: Page): Promise<ReplayState> {
  const state = createReplayState(null);
  await page.route('**/api/**', async (route) => {
    const req = route.request();
    const raw = req.postData();
    const r = replay(state, req.method(), new URL(req.url()), raw ? JSON.parse(raw) : undefined);
    await route.fulfill({
      status: r.status,
      contentType: 'application/json',
      body: r.body === undefined ? '' : JSON.stringify(r.body),
    });
  });
  // Base map tiles are not part of the checks.
  await page.route(
    /https:\/\/(?:tile\.openstreetmap\.org|tiles\.openfreemap\.org|[a-c]\.basemaps\.cartocdn\.com)\//,
    (route) => route.abort(),
  );
  return state;
}

export const test = base.extend<{ replayApi: ReplayState | null }>({
  replayApi: [
    async ({ page }, use) => {
      await use(LIVE ? null : await installReplay(page));
    },
    { auto: true },
  ],
});
export { expect } from '@playwright/test';
