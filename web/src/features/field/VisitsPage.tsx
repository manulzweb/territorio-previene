import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { PageContainer } from '@/app/Shell';
import { ApiError } from '@/lib/api/client';
import { queries } from '@/lib/api/queries';
import { Button } from '@/ui/Button';
import { PageHeader } from '@/ui/PageHeader';
import { Panel } from '@/ui/Panel';
import { RiskBadge } from '@/ui/RiskBadge';
import { EmptyState, ErrorState, LoadingState } from '@/ui/states';

export default function VisitsPage() {
  const q = useQuery(queries.visits());
  // 403 today; 409 FIELD_ZONE_NOT_ASSIGNED once field assignments land (feature/audit-reports-field).
  const forbidden =
    q.error instanceof ApiError && (q.error.status === 403 || q.error.code === 'FIELD_ZONE_NOT_ASSIGNED');
  return (
    <PageContainer>
      <PageHeader
        eyebrow="Equipo de campo"
        title="Visitas pendientes"
        description="Construcciones nuevas de 2026 sin visita técnica en su zona, ordenadas por la prioridad que calcula el motor."
        actions={
          <Link to="/field/map">
            <Button size="sm">Ver mapa de campo</Button>
          </Link>
        }
      />
      <Panel title="Inmuebles por visitar" bodyClassName="p-0">
        {q.isPending ? (
          <LoadingState />
        ) : forbidden ? (
          <EmptyState title="Su cuenta aún no tiene una zona asignada">
            <p className="max-w-md">
              {q.error?.message}. Un administrador debe asignarle una zona para ver la lista de visitas.
              Mientras tanto puede consultar el mapa de riesgo.
            </p>
          </EmptyState>
        ) : q.error || !q.data ? (
          <ErrorState error={q.error} onRetry={() => void q.refetch()} />
        ) : q.data.length === 0 ? (
          <EmptyState title="No hay visitas pendientes en su zona" />
        ) : (
          <ol className="divide-y divide-ink-800">
            {q.data.map((v) => (
              <li key={v.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <span className="num w-8 font-mono text-xs text-ink-400">#{v.priority}</span>
                <div className="min-w-0 flex-1">
                  <p className="font-mono text-sm text-ink-100">{v.propertyId}</p>
                  <p className="text-xs text-ink-400">
                    {v.approxAddress} · {v.neighborhood}
                  </p>
                  <p className="text-xs text-ink-300">{v.reason}</p>
                </div>
                {v.level && <RiskBadge level={v.level} />}
                <span className={v.status === 'done' ? 'text-xs text-emerald-300' : 'text-xs text-amber-200'}>
                  {v.status === 'done' ? 'Visitada' : 'Pendiente'}
                </span>
                <Link
                  to="/field/map"
                  search={{ sel: v.propertyId }}
                  className="text-xs text-accent-300 hover:underline"
                >
                  Ver en el mapa
                </Link>
              </li>
            ))}
          </ol>
        )}
      </Panel>
    </PageContainer>
  );
}
