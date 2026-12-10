import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

const setWorkerUrl = vi.fn();
vi.mock('maplibre-gl', () => ({ setWorkerUrl }));

describe('MapLibre worker', () => {
  it('is requested from the same origin with a MapLibre version query', async () => {
    vi.stubGlobal('__MAPLIBRE_VERSION__', '9.9.9');
    await import('./workerUrl');
    expect(setWorkerUrl).toHaveBeenCalledWith('/maplibre/maplibre-gl-worker.mjs?v=9.9.9');
  });

  it('is served by nginx as JavaScript and never falls back to index.html', () => {
    const conf = readFileSync(join(process.cwd(), 'nginx.conf'), 'utf8');
    const block = /location \/maplibre\/ \{([^}]*\{[^}]*\}[^}]*)\}/.exec(conf)?.[1] ?? '';
    expect(block).toContain('text/javascript mjs');
    expect(block).toContain('try_files $uri =404');
  });
});
