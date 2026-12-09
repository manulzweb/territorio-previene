/// <reference types="vitest/config" />
import { fileURLToPath, URL } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const apiTarget = env.API_PROXY_TARGET ?? 'http://localhost:3000';
  return {
    plugins: [react()],
    resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
    server: {
      port: 5173,
      // Mismo origen que el frontend: la cookie de sesión de Better Auth no requiere CORS en desarrollo.
      proxy: { '/api': { target: apiTarget, changeOrigin: true } },
    },
    build: {
      // Maps are generated for error tracking but not referenced from the bundle (audit L-02).
      sourcemap: 'hidden',
      target: 'es2022',
      rollupOptions: {
        output: {
          manualChunks(id: string) {
            if (id.includes('node_modules')) {
              if (/maplibre-gl|react-map-gl/.test(id)) return 'gis-maplibre';
              if (/@deck\.gl|@luma\.gl|@math\.gl|@loaders\.gl|@probe\.gl/.test(id)) return 'gis-deck';
              if (/@antv|@ant-design\/charts|@ant-design\/plots/.test(id)) return 'charts';
              if (/antd|@ant-design|rc-|@rc-component/.test(id)) return 'antd';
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
      css: false,
    },
  };
});
