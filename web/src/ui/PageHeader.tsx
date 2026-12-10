import type { ReactNode } from 'react';
import styles from './shared.module.css';

export function PageHeader({
  title,
  eyebrow,
  description,
  actions,
}: {
  title: string;
  eyebrow?: string;
  description?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <header className={styles.pageHeader}>
      <div className={styles.pageHeading}>
        {eyebrow && <p className={styles.metadata}>{eyebrow}</p>}
        <h1>{title}</h1>
        {description && <div className={styles.pageDescription}>{description}</div>}
      </div>
      {actions && <div className={styles.pageActions}>{actions}</div>}
    </header>
  );
}
