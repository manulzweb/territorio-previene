import { useEffect, useRef, useState } from 'react';
import { formatScore } from '@/config/format';
import type { PropertyFeature } from '@/lib/api/types';
import { HAZARD_LABEL } from '@/lib/labels';
import { cx } from '@/ui/cx';
import { RiskBadge } from '@/ui/RiskBadge';
import { EmptyState } from '@/ui/states';

const PAGE = 200;

/** Render the ranked list progressively without excluding lower-ranked properties. */
export function PriorityList({
  items,
  selectedId,
  onSelect,
}: {
  items: PropertyFeature[];
  selectedId?: string | undefined;
  onSelect: (id: string) => void;
}) {
  const selectedRef = useRef<HTMLButtonElement>(null);
  const [pageSize, setPageSize] = useState(PAGE);
  const selectedIndex = items.findIndex(({ properties }) => properties.propertyId === selectedId);
  const limit = Math.max(pageSize, selectedIndex + 1);
  useEffect(() => {
    selectedRef.current?.scrollIntoView({ block: 'nearest' });
  }, [selectedId]);
  if (!items.length) return <EmptyState title="Sin inmuebles con estos filtros" />;
  const shown = items.slice(0, limit);
  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <ol aria-label="Ranking de inmuebles por puntaje" className="divide-y divide-ink-800">
        {shown.map((f) => {
          const p = f.properties;
          const active = p.propertyId === selectedId;
          return (
            <li key={p.propertyId}>
              <button
                ref={active ? selectedRef : undefined}
                type="button"
                aria-label={`Abrir ficha de ${p.propertyId}`}
                aria-current={active || undefined}
                onClick={() => onSelect(p.propertyId)}
                className={cx(
                  'flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-ink-850',
                  active && 'bg-ink-850 shadow-[inset_2px_0_0_var(--color-accent-400)]',
                )}
              >
                <span className="num w-8 shrink-0 text-right font-mono text-xs text-ink-400">#{p.rank}</span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <span className="font-mono text-xs text-ink-100">{p.propertyId}</span>
                    {p.flags.includes('imputed_data') && (
                      <span
                        className="rounded border border-ink-500 px-1 text-[10px] text-ink-300"
                        title="Dato imputado"
                      >
                        imp.
                      </span>
                    )}
                  </span>
                  <span className="block truncate text-xs text-ink-400">
                    {p.neighborhood} · {HAZARD_LABEL[p.hazardType]} · {p.people} pers.
                  </span>
                </span>
                <span className="flex shrink-0 flex-col items-end gap-1">
                  <RiskBadge level={p.level} />
                  <span className="num font-mono text-[11px] text-ink-300">{formatScore(p.score)}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
      {items.length > limit && (
        <button
          type="button"
          className="w-full px-4 py-3 text-center text-xs text-accent-300 hover:underline"
          onClick={() => setPageSize(limit + PAGE)}
        >
          Mostrar más inmuebles ({shown.length} de {items.length})
        </button>
      )}
    </div>
  );
}
