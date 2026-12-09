import type { ReactNode } from 'react';
import { ApiError } from '@/lib/api/client';
import { Button } from './Button';

export function LoadingState({ label = 'Cargando datos del motor…' }: { label?: string }) {
  return (
    <div
      role="status"
      className="flex min-h-40 flex-col items-center justify-center gap-3 text-sm text-ink-300"
    >
      <span className="relative flex size-6">
        <span className="absolute inset-0 animate-ping rounded-full bg-accent-400/30" />
        <span className="relative m-auto size-2 rounded-full bg-accent-400" />
      </span>
      {label}
    </div>
  );
}

const NO_DATA = new Set(['NO_PUBLISHED_EDITION', 'RISK_UNAVAILABLE', 'INCONSISTENT_RISK_PROFILE']);

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const api = error instanceof ApiError ? error : undefined;
  const noData = api?.code && NO_DATA.has(api.code);
  return (
    <div role="alert" className="flex min-h-40 flex-col items-center justify-center gap-3 px-6 text-center">
      <p className="text-sm font-medium text-ink-100">
        {noData ? 'Aún no hay resultados publicados' : 'No se pudieron cargar los datos'}
      </p>
      <p className="max-w-md text-sm text-ink-300">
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
    <div className="flex min-h-32 flex-col items-center justify-center gap-1 px-6 text-center">
      <p className="text-sm font-medium text-ink-200">{title}</p>
      {children && <div className="text-sm text-ink-400">{children}</div>}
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
