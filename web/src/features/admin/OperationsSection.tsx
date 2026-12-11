import type { ReactNode } from 'react';
import styles from './Operations.module.css';

export function OperationsSection({
  title,
  summary,
  actions,
  children,
}: {
  title: string;
  summary?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section aria-label={title} className={styles.section}>
      <header>
        <div>
          <h2>{title}</h2>
          {summary && <p>{summary}</p>}
        </div>
        {actions}
      </header>
      {children}
    </section>
  );
}
