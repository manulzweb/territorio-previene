import { formatCop, formatInt } from '@/config/format';
import type { PlanSummary } from '@/lib/api/types';
import { ScrollTable } from './PlanningSection';
import styles from './Planning.module.css';

type Cost = NonNullable<PlanSummary['cost']>;

export function CostTable({ cost }: { cost: Cost }) {
  return (
    <div className={styles.stack}>
      <ScrollTable label="Desglose de costos">
        <table className={styles.table}>
          <thead>
            <tr>
              <th scope="col">Concepto</th>
              <th scope="col" className={styles.right}>
                Cantidad
              </th>
              <th scope="col" className={styles.right}>
                Costo unitario
              </th>
              <th scope="col" className={styles.right}>
                Subtotal
              </th>
            </tr>
          </thead>
          <tbody>
            {cost.lines.map((line) => (
              <tr key={line.item}>
                <td>
                  {line.item}
                  {line.note && <div className={styles.metadata}>{line.note}</div>}
                </td>
                <td className={styles.right}>
                  {line.quantity == null ? '—' : `${formatInt(line.quantity)} ${line.unit}`}
                </td>
                <td className={styles.right}>{formatCop(line.unitCostCop)}</td>
                <td className={styles.right}>{formatCop(line.subtotalCop)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </ScrollTable>
      <p className={styles.line}>
        <span className={styles.muted}>{cost.note}</span>
        <strong className={styles.numeric}>Total conocido: {formatCop(cost.knownTotalCop)}</strong>
        {!cost.complete && <span className={styles.metadata}>(incompleto)</span>}
      </p>
    </div>
  );
}
