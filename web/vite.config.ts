/// <reference types="vitest/config" />
import { fileURLToPath, URL } from 'node:url';
import react from '@vitejs/plugin-react';
import { createRequire } from 'node:module';
import { defineConfig, loadEnv } from 'vite';

const maplibreVersion = (createRequire(import.meta.url)('maplibre-gl/package.json') as { version: string })
  .version;

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const mapboxToken = env.VITE_MAPBOX_ACCESS_TOKEN?.trim();
  if (mapboxToken && !mapboxToken.startsWith('pk.')) {
    throw new Error('VITE_MAPBOX_ACCESS_TOKEN must be a public Mapbox token (pk.).');
  }
  const apiTarget = env.API_PROXY_TARGET ?? 'http://localhost:3020';
  return {
    plugins: [react()],
    define: { __MAPLIBRE_VERSION__: JSON.stringify(maplibreVersion) },
    resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
    server: {
      port: 5173,
      // Same origin as the frontend: the Better Auth session cookie needs no CORS in development.
      proxy: { '/api': { target: apiTarget, changeOrigin: false } },
    },
    preview: { proxy: { '/api': { target: apiTarget, changeOrigin: false } } },
    build: {
      // Maps are generated for error tracking but not referenced from the bundle (audit L-02).
      sourcemap: 'hidden',
      target: 'es2022',
      rollupOptions: {
        output: {
          manualChunks(id: string) {
            if (id.includes('node_modules')) {
              if (/mapbox-gl|@vis\.gl\/react-mapbox/.test(id)) return 'gis-mapbox';
              if (/maplibre-gl|@vis\.gl\/react-maplibre/.test(id)) return 'gis-maplibre';
              if (/@deck\.gl|@luma\.gl|@math\.gl|@loaders\.gl|@probe\.gl/.test(id)) return 'gis-deck';
            }
            return undefined;
          },
        },
      },
    },
    test: {
      environment: 'jsdom',
      globals: true,
      setupFiles: ['./vitest.setup.ts'],
      include: ['src/**/*.test.{ts,tsx}'],
      exclude: ['src/**/*.live.test.ts'],
      css: false,
      env: { VITE_API_BASE_URL: 'http://localhost/api' },
    },
  };
});
