import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, vi } from 'vitest';

Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => undefined,
    removeListener: () => undefined,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    dispatchEvent: () => false,
  }),
});

// Ant Design uses ResizeObserver to measure elements in components such as tables.
vi.stubGlobal(
  'ResizeObserver',
  class ResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  },
);

// Every test that needs the API installs a fake with `installFakeApi` (src/test/api.ts);
// an unexpected call fails loudly instead of reaching the network.
globalThis.fetch = vi.fn(() => Promise.reject(new Error('fetch sin respuesta configurada en la prueba')));

afterEach(() => {
  cleanup();
});
