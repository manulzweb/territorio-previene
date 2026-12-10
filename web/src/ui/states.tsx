import type { ReactNode } from 'react';
import { StateArt } from '@/brand/Illustrations';
import { ApiError } from '@/lib/api/client';
import { Button } from './Button';
import styles from './shared.module.css';

export function LoadingState({ label = 'Cargando datos del motor…' }: { label?: string }) {
  return (
    <div role="status" className={styles.state}>
      <StateArt kind="loading" className={styles.stateArt} style={{ inlineSize: "7rem" }} />
      <p>{label}</p>
    </div>
  );
}

const NO_DATA = new Set(['NO_PUBLISHED_EDITION', 'RISK_UNAVAILABLE', 'INCONSISTENT_RISK_PROFILE']);

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const api = error instanceof ApiError ? error : undefined;
  const noData = api?.code && NO_DATA.has(api.code);
  return (
    <div role="alert" className={styles.state}>
      <StateArt kind={noData ? 'empty' : 'error'} className={styles.stateArt} />
      <p className={styles.stateTitle}>
        {noData ? 'Aún no hay resultados publicados' : 'No se pudieron cargar los datos'}
      </p>
      <p className={styles.stateDescription}>
        {noData
          ? 'Un administrador debe cargar y publicar una edición de datos para que el motor calcule el riesgo.'
          : (api?.message ?? (error instanceof Error ? error.message : 'Error desconocido.'))}
      </p>
      {onRetry && !noData && (
        <Button size="sm" onClick={onRetry}>
          Reintentar
        </Button>
      )}
    </div>
  );
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className={styles.state}>
      <StateArt kind="empty" className={styles.stateArt} />
      <p className={styles.stateTitle}>{title}</p>
      {children && <div className={styles.stateDescription}>{children}</div>}
    </div>
  );
}

/** Renders loading / error / content for a TanStack Query result. */
export function QueryBoundary<T>({
  query,
  children,
  loading,
}: {
  query: { data: T | undefined; error: unknown; isPending: boolean; refetch: () => unknown };
  children: (data: T) => ReactNode;
  loading?: ReactNode;
}) {
  if (query.isPending) return <>{loading ?? <LoadingState />}</>;
  if (query.error || query.data === undefined)
    return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  return <>{children(query.data)}</>;
}
