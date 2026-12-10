import { EnvironmentOutlined } from '@ant-design/icons';
import { Alert } from 'antd';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { PageContainer } from '@/app/Shell';
import { ApiError } from '@/lib/api/client';
import { queries } from '@/lib/api/queries';
import { PageHeader } from '@/ui/PageHeader';
import { Panel } from '@/ui/Panel';
import { RiskBadge } from '@/ui/RiskBadge';
import { EmptyState, ErrorState, LoadingState } from '@/ui/states';
import styles from '@/features/compliance/FieldVisitsPage.module.css';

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
          <Link to="/field/map" className={styles.mapLink}>
            <EnvironmentOutlined aria-hidden /> Ver mapa de campo
          </Link>
        }
      />
      <Panel title="Inmuebles por visitar" bodyClassName="p-0">
        {q.isPending ? (
          <LoadingState />
        ) : forbidden ? (
          <EmptyState title="Su cuenta aún no tiene una zona asignada">
            <p>
              {q.error?.message}. Un administrador debe asignarle una zona para ver la lista de visitas.
              Mientras tanto puede consultar el mapa de riesgo.
            </p>
          </EmptyState>
        ) : q.error || !q.data ? (
          <ErrorState error={q.error} onRetry={() => void q.refetch()} />
        ) : q.data.length === 0 ? (
          <EmptyState title="No hay visitas pendientes en su zona" />
        ) : (
          <ol className={styles.visits}>
            {q.data.map((v) => (
              <li key={v.id}>
                <div className={styles.visitIdentity}>
                  <div className={styles.visitName}>
                    <span aria-label={`Prioridad ${v.priority}`}>#{v.priority}</span>
                    <strong>{v.propertyId}</strong>
                    {v.level && <RiskBadge level={v.level} />}
                  </div>
                  <p>
                    {v.approxAddress} · {v.neighborhood}
                  </p>
                  <p>{v.reason}</p>
                  <Alert
                    type={v.status === 'done' ? 'success' : 'warning'}
                    title={v.status === 'done' ? 'Visitada' : 'Pendiente'}
                  />
                </div>
                <Link to="/field/map" search={{ sel: v.propertyId }} className={styles.mapLink}>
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
