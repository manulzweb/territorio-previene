import { Alert, Button, Empty, Result, Skeleton } from 'antd';
import type { ReactNode } from 'react';
import { describeError } from '@/shared/api/client';

export function LoadingState({ rows = 4 }: { rows?: number }) {
  return (
    <div role="status" aria-label="Cargando" style={{ padding: 16 }}>
      <Skeleton active paragraph={{ rows }} />
    </div>
  );
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  return (
    <Result
      status="error"
      title="No se pudo cargar la información"
      subTitle={describeError(error)}
      extra={onRetry ? <Button onClick={onRetry}>Reintentar</Button> : null}
    />
  );
}

export function EmptyState({ description }: { description: string }) {
  return <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={description} />;
}

export function PartialDataAlert({ shown, total }: { shown: number; total?: number }) {
  return (
    <Alert
      type="warning"
      showIcon
      title="Datos parciales"
      description={`Se muestran ${shown}${total ? ` de ${total}` : ''} registros. Aplique filtros para acotar la consulta.`}
    />
  );
}

/** Resuelve loading / error / empty para una consulta. */
export function QueryBoundary<T>(props: {
  query: {
    isPending: boolean;
    isError: boolean;
    error: unknown;
    data: T | undefined;
    refetch: () => unknown;
  };
  isEmpty?: (data: T) => boolean;
  emptyText?: string;
  children: (data: T) => ReactNode;
}) {
  const { query, isEmpty, emptyText = 'No hay información para mostrar.', children } = props;
  if (query.isPending) return <LoadingState />;
  if (query.isError) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  if (query.data === undefined) return <EmptyState description={emptyText} />;
  if (isEmpty?.(query.data)) return <EmptyState description={emptyText} />;
  return <>{children(query.data)}</>;
}
