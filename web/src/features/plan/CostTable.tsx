import { formatCop, formatInt } from '@/config/format';
import type { PlanSummary } from '@/lib/api/types';
import { table } from '@/ui/table';

type Cost = NonNullable<PlanSummary['cost']>;

export function CostTable({ cost }: { cost: Cost }) {
  return (
    <div className="space-y-2">
      <div className="overflow-x-auto">
        <table className={table.root}>
          <thead>
            <tr>
              <th className={table.th}>Concepto</th>
              <th className={`${table.th} text-right`}>Cantidad</th>
              <th className={`${table.th} text-right`}>Costo unitario</th>
              <th className={`${table.th} text-right`}>Subtotal</th>
            </tr>
          </thead>
          <tbody>
            {cost.lines.map((l) => (
              <tr key={l.item} className={table.tr}>
                <td className={table.td}>
                  {l.item}
                  {l.note && <span className="block text-[11px] text-ink-400">{l.note}</span>}
                </td>
                <td className={`${table.td} num text-right`}>
                  {l.quantity == null ? '—' : `${formatInt(l.quantity)} ${l.unit}`}
                </td>
                <td className={`${table.td} num text-right`}>{formatCop(l.unitCostCop)}</td>
                <td className={`${table.td} num text-right text-ink-100`}>{formatCop(l.subtotalCop)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
        <span className="text-ink-300">{cost.note}</span>
        <span>
          <span className="text-ink-400">Total conocido </span>
          <span className="num font-semibold text-ink-100">{formatCop(cost.knownTotalCop)}</span>
          {!cost.complete && <span className="ml-1 text-xs text-amber-200">(incompleto)</span>}
        </span>
      </p>
    </div>
  );
}
