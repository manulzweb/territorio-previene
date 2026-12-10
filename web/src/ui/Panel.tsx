import type { HTMLAttributes, ReactNode } from 'react';
import { cx } from './cx';
import styles from './shared.module.css';

interface PanelProps extends Omit<HTMLAttributes<HTMLElement>, 'title'> {
  title?: ReactNode;
  eyebrow?: ReactNode;
  actions?: ReactNode;
  bodyClassName?: string;
}

export function Panel({ title, eyebrow, actions, className, bodyClassName, children, ...rest }: PanelProps) {
  const labelled = typeof title === 'string' ? title : undefined;
  return (
    <section aria-label={labelled} className={cx(styles.panel, className)} {...rest}>
      {(title || actions) && (
        <header className={styles.panelHeader}>
          <div className={styles.pageHeading}>
            {eyebrow && <p className={styles.metadata}>{eyebrow}</p>}
            {title && <h2>{title}</h2>}
          </div>
          {actions && <div className={styles.pageActions}>{actions}</div>}
        </header>
      )}
      <div className={cx(styles.panelContent, bodyClassName)}>{children}</div>
    </section>
  );
}
