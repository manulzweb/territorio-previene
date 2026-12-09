import { defineConfig } from 'vitest/config';

/** Live contract checks against a running API with the official sample published (see README). */
export default defineConfig({
  test: { environment: 'node', include: ['src/**/*.live.test.ts'], testTimeout: 30_000 },
});
