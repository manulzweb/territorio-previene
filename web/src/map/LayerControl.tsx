import { LAYER_LABEL, useMapUi, type LayerId } from './store';

/** Layer toggles (native checkboxes, keyboard accessible). */
export function LayerControl({ available }: { available: LayerId[] }) {
  const visibility = useMapUi((s) => s.visibility);
  const setVisible = useMapUi((s) => s.setVisible);
  return (
    <fieldset className="space-y-1.5">
      <legend className="eyebrow mb-2">Capas</legend>
      {available.map((id) => (
        <label
          key={id}
          className="flex cursor-pointer items-center gap-2 text-xs text-ink-200 hover:text-ink-100"
        >
          <input
            type="checkbox"
            className="size-3.5 accent-accent-400"
            checked={visibility[id]}
            onChange={(e) => setVisible(id, e.target.checked)}
          />
          {LAYER_LABEL[id]}
        </label>
      ))}
    </fieldset>
  );
}
