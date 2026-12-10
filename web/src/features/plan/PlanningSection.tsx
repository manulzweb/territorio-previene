import { useId, type ReactNode } from 'react';
import styles from './Planning.module.css';

export function PlanningSection({
  title,
  actions,
  children,
  flush,
}: {
  title: string;
  actions?: ReactNode;
  children: ReactNode;
  flush?: boolean;
}) {
  const headingId = useId();
  return (
    <section className={styles.section} aria-labelledby={headingId}>
      <header className={styles.sectionHeader}>
        <h2 id={headingId}>{title}</h2>
        {actions}
      </header>
      <div className={flush ? styles.flush : styles.body}>{children}</div>
    </section>
  );
}

export function Metric({ label, value, detail }: { label: string; value: string; detail?: string }) {
  return (
    <div className={styles.kpi}>
      <dt>{label}</dt>
      <dd>
        {value}
        {detail && <span className={styles.metricDetail}>{detail}</span>}
      </dd>
    </div>
  );
}

export function ScrollTable({
  label,
  children,
  className,
}: {
  label: string;
  children: ReactNode;
  className?: string | undefined;
}) {
  return (
    // A keyboard user must be able to scroll wide tables on small viewports.
    <div
      className={[styles.scroll, className].filter(Boolean).join(' ')}
      role="region"
      aria-label={label}
      // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
      tabIndex={0}
    >
      {children}
    </div>
  );
}
