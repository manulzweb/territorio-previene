import { setWorkerUrl } from 'maplibre-gl';

declare const __MAPLIBRE_VERSION__: string;

/**
 * MapLibre fetches tiles inside its worker. If that worker cannot start, the style, TileJSON and sprites
 * still load on the main thread, so the map looks "loaded" yet never requests a single tile.
 * The file keeps a fixed name, so the version query stops a cached worker from an older MapLibre release
 * from being paired with a newer main bundle.
 */
setWorkerUrl(`${import.meta.env.BASE_URL}maplibre/maplibre-gl-worker.mjs?v=${__MAPLIBRE_VERSION__}`);
