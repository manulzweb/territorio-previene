import { Button } from 'antd';
import type { BasemapState } from './basemap';
import styles from './Map.module.css';

/** Visible diagnostic when no base map could be loaded (blocked network, offline, CSP). */
export function BasemapNotice({ basemap }: { basemap: BasemapState }) {
  if (!basemap.unavailable) return null;
  return (
    <div className={styles.basemapNotice} role="status">
      <strong>No se pudo cargar el mapa de fondo.</strong>
      <span>
        Las capas de riesgo siguen visibles, pero sin calles. Revise su conexión o que la red permita
        tiles.openfreemap.org y tile.openstreetmap.org.
      </span>
      <Button size="small" onClick={basemap.retry}>
        Reintentar
      </Button>
    </div>
  );
}
