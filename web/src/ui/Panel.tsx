import type { HTMLAttributes, ReactNode } from 'react';
import { cx } from './cx';

interface PanelProps extends Omit<HTMLAttributes<HTMLElement>, 'title'> {
  title?: ReactNode;
  eyebrow?: ReactNode;
  actions?: ReactNode;
  bodyClassName?: string;
}

/** Section container. With `title` it becomes a labelled region (accessible landmark). */
export function Panel({ title, eyebrow, actions, className, bodyClassName, children, ...rest }: PanelProps) {
  const labelled = typeof title === 'string' ? title : undefined;
  return (
    <section aria-label={labelled} className={cx('panel', className)} {...rest}>
      {(title || actions) && (
        <header className="panel-header">
          <div className="min-w-0">
            {eyebrow && <p className="eyebrow">{eyebrow}</p>}
            {title && <h2 className="truncate text-sm font-semibold text-ink-100">{title}</h2>}
          </div>
          {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
        </header>
      )}
      <div className={cx('p-4', bodyClassName)}>{children}</div>
    </section>
  );
}
