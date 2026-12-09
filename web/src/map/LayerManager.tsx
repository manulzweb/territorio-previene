import { Tree } from 'antd';
import type { DataNode } from 'antd/es/tree';
import { LAYER_LABELS, useMapUi, type LayerId } from './store';

/** Administrador de capas (Tree de Ant Design con casillas). */
export function LayerManager({ available }: { available: LayerId[] }) {
  const visibility = useMapUi((s) => s.visibility);
  const setVisible = useMapUi((s) => s.setVisible);
  const data: DataNode[] = available.map((id) => ({ key: id, title: LAYER_LABELS[id] }));
  return (
    <Tree
      checkable
      selectable={false}
      treeData={data}
      checkedKeys={available.filter((id) => visibility[id])}
      onCheck={(keys) => {
        const checked = new Set((Array.isArray(keys) ? keys : keys.checked).map(String));
        for (const id of available) setVisible(id, checked.has(id));
      }}
      aria-label="Capas del mapa"
    />
  );
}
