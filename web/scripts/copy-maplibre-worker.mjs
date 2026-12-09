// MapLibre 6 usa un worker ES module que importa un módulo compartido. Vite no lo empaqueta bien,
// así que ambos archivos se sirven como estáticos desde /maplibre/ (mismo origen, sin CDN).
import { copyFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);
const dist = dirname(require.resolve('maplibre-gl/dist/maplibre-gl.css'));
const out = join(import.meta.dirname, '..', 'public', 'maplibre');
mkdirSync(out, { recursive: true });
for (const f of ['maplibre-gl-worker.mjs', 'maplibre-gl-shared.mjs'])
  copyFileSync(join(dist, f), join(out, f));
