import { Progress } from 'antd';
import { formatInt } from '@/config/format';
import type { QualityReport } from '@/lib/api/types';
import styles from './Operations.module.css';

export function QualityFunnel({ report }: { report: QualityReport }) {
  const steps = report.steps ?? [];
  const received = steps[0]?.rowsAfter || 1;
  return (
    <ol className={styles.funnel} aria-label="Pasos del pipeline de calidad">
      {steps.map((step) => (
        <li key={step.step}>
          <div>
            <p>
              <strong>{step.name}</strong>
            </p>
            <p className={styles.muted}>{step.rule}</p>
            {!!step.ids?.length && <p className={styles.code}>{step.ids.join(', ')}</p>}
            <Progress
              aria-label={`Filas restantes después de ${step.name}`}
              percent={Math.min(100, Math.round(((step.rowsAfter ?? 0) / received) * 100))}
              showInfo={false}
              size="small"
              strokeColor="var(--civic-action)"
            />
          </div>
          <div className={styles.count}>
            <p>
              <strong>{formatInt(step.affected)}</strong> afectados
            </p>
            <p className={styles.muted}>{formatInt(step.rowsAfter)} filas</p>
          </div>
        </li>
      ))}
    </ol>
  );
}
