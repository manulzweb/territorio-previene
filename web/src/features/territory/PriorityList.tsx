import { SHOW_PEOPLE } from '@/config/privacy';
import { Button, Empty } from 'antd';
import { useEffect, useRef, useState } from 'react';
import { formatScore } from '@/config/format';
import type { PropertyFeature } from '@/lib/api/types';
import { HAZARD_LABEL } from '@/lib/labels';
import { RiskBadge } from '@/ui/RiskBadge';
import shared from '@/ui/shared.module.css';
import styles from './Ranking.module.css';

const PAGE = 200;

/** The entire ranking remains available through progressive loading. */
export function PriorityList({
  items,
  selectedId,
  onSelect,
}: {
  items: PropertyFeature[];
  selectedId?: string | undefined;
  onSelect: (id: string) => void;
}) {
  const listRef = useRef<HTMLDivElement>(null);
  const selectedRef = useRef<HTMLButtonElement>(null);
  const [pageSize, setPageSize] = useState(PAGE);
  const selectedIndex = items.findIndex(({ properties }) => properties.propertyId === selectedId);
  const limit = Math.max(pageSize, selectedIndex + 1);
  useEffect(() => {
    const button = selectedRef.current;
    const list = listRef.current;
    if (!button || !list) return;
    const item = button.getBoundingClientRect();
    const viewport = list.getBoundingClientRect();
    if (item.top < viewport.top) list.scrollTop -= viewport.top - item.top;
    else if (item.bottom > viewport.bottom) list.scrollTop += item.bottom - viewport.bottom;
  }, [selectedId]);

  if (!items.length)
    return (
      <Empty
        image={Empty.PRESENTED_IMAGE_SIMPLE}
        description="Ningún inmueble cumple estos filtros. Quite alguno para ver más."
      />
    );
  const shown = items.slice(0, limit);
  return (
    <div ref={listRef} className={styles.scroll}>
      <ol aria-label="Inmuebles ordenados por riesgo" className={styles.list}>
        {shown.map(({ properties: p }) => {
          const active = p.propertyId === selectedId;
          return (
            <li key={p.propertyId}>
              <button
                ref={active ? selectedRef : undefined}
                type="button"
                aria-current={active || undefined}
                onClick={() => onSelect(p.propertyId)}
                className={styles.row}
              >
                <span className={styles.rank}>#{p.rank}</span>
                <span className={styles.property}>
                  <span className={styles.propertyId}>
                    {/* The accessible name keeps the visible text (WCAG 2.5.3, label in name). */}
                    <span className={shared.visuallyHidden}>Abrir ficha de {p.propertyId}: </span>
                    {p.neighborhood}
                    {SHOW_PEOPLE && ` · ${p.people} ${p.people === 1 ? 'persona' : 'personas'}`}
                  </span>
                  <span className={styles.meta}>
                    {HAZARD_LABEL[p.hazardType]} · <span aria-hidden>{p.propertyId}</span>
                    {p.flags.includes('imputed_data') && ' · faltan datos'}
                  </span>
                </span>
                <span className={styles.score}>
                  <RiskBadge level={p.level} />
                  <span>{formatScore(p.score)}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
      {items.length > limit && (
        <Button block type="link" onClick={() => setPageSize(limit + PAGE)}>
          Mostrar más inmuebles ({shown.length} de {items.length})
        </Button>
      )}
    </div>
  );
}
