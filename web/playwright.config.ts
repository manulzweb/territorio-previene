import { defineConfig, devices } from '@playwright/test';

/**
 * Default: the built app served by `vite preview`, with the API replayed from recorded engine responses.
 * Live: E2E_LIVE=1 E2E_BASE_URL=http://localhost:3021 pnpm test:e2e against the real stack.
 */
const live = process.env.E2E_LIVE === '1';
const externalServer = process.env.E2E_EXTERNAL_SERVER === '1';
const baseURL = process.env.E2E_BASE_URL ?? 'http://localhost:4173';

export default defineConfig({
  testDir: './e2e',
  fullyParallel: !live,
  // The live API rate-limits sign-in (5 per minute per IP).
  workers: live ? 1 : undefined,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: { baseURL, trace: 'off' },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        // Software WebGL so MapLibre/deck.gl render in CI without a GPU.
        launchOptions: {
          executablePath: process.env.PW_CHROMIUM_PATH || undefined,
          args: [
            '--use-gl=angle',
            '--use-angle=swiftshader',
            '--enable-unsafe-swiftshader',
            '--ignore-gpu-blocklist',
          ],
        },
      },
    },
  ],
  webServer:
    live || externalServer
      ? undefined
      : {
          command: 'pnpm exec vite preview --port 4173 --strictPort',
          url: 'http://localhost:4173',
          reuseExistingServer: !process.env.CI,
        },
});
