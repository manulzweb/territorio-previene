import { CompassOutlined, MinusOutlined, PlusOutlined, ReloadOutlined } from '@ant-design/icons';
import type { ReactNode } from 'react';
import type { MapRef } from 'react-map-gl/mapbox';
import { prefersReducedMotion } from './capability';
import styles from './MapboxTerritory.module.css';

// Adapted from mapcn MapControls. See docs/licenses/mapcn.txt.
function ControlButton({
  label,
  onClick,
  children,
  pressed,
}: {
  label: string;
  onClick: () => void;
  children: ReactNode;
  pressed?: boolean;
}) {
  return (
    <button type="button" aria-label={label} title={label} aria-pressed={pressed} onClick={onClick}>
      {children}
    </button>
  );
}

export function MapcnControls({
  map,
  tilted,
  onTilt,
  onReset,
}: {
  map: MapRef;
  tilted: boolean;
  onTilt: () => void;
  onReset: () => void;
}) {
  const zoomBy = (step: number) =>
    map.zoomTo(map.getZoom() + step, { duration: prefersReducedMotion() ? 0 : 280 });
  return (
    <div className={`${styles.controls} material-chrome`} role="group" aria-label="Controles del mapa 3D">
      <ControlButton label="Acercar el mapa" onClick={() => zoomBy(1)}>
        <PlusOutlined aria-hidden />
      </ControlButton>
      <ControlButton label="Alejar el mapa" onClick={() => zoomBy(-1)}>
        <MinusOutlined aria-hidden />
      </ControlButton>
      <ControlButton
        label={tilted ? 'Mirar desde arriba' : 'Inclinar el mapa'}
        onClick={onTilt}
        pressed={tilted}
      >
        <CompassOutlined aria-hidden />
      </ControlButton>
      <ControlButton label="Volver a la vista inicial" onClick={onReset}>
        <ReloadOutlined aria-hidden />
      </ControlButton>
    </div>
  );
}
