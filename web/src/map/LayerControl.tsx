import { Checkbox } from 'antd';
import { LAYER_LABEL, useMapUi, type LayerId } from './store';
import styles from './Map.module.css';

export function LayerControl({
  available,
  planVisible,
  onPlanChange,
}: {
  available: LayerId[];
  planVisible?: boolean | undefined;
  onPlanChange?: (visible: boolean) => void;
}) {
  const visibility = useMapUi((s) => s.visibility);
  const setVisible = useMapUi((s) => s.setVisible);
  return (
    <fieldset className={styles.layerList}>
      <legend className={styles.srOnly}>Capas</legend>
      {available.map((id) => (
        <Checkbox key={id} checked={visibility[id]} onChange={(e) => setVisible(id, e.target.checked)}>
          {LAYER_LABEL[id]}
        </Checkbox>
      ))}
      {planVisible !== undefined && (
        <Checkbox checked={planVisible} onChange={(e) => onPlanChange?.(e.target.checked)}>
          Prioridades e intervenciones por zona
        </Checkbox>
      )}
    </fieldset>
  );
}
