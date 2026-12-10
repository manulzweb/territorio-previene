import { DownloadOutlined } from '@ant-design/icons';
import { Button, Input, Select, Table, Tag, type TableColumnsType } from 'antd';
import { useState } from 'react';
import { PageContainer } from '@/app/Shell';
import styles from '@/features/admin/Operations.module.css';
import { OperationsSection } from '@/features/admin/OperationsSection';
import { PageHeader } from '@/ui/PageHeader';
import { ErrorNotice, Loading } from './ui';
import { type AuditFilters, auditCsvUrl, useAuditLog } from './api';
import { formatDateTime } from './styles';

/** Readable names for the most common actions; any other action is shown as recorded. */
const ACTION_LABEL: Record<string, string> = {
  'ingestions.create': 'Subió una edición de datos',
  'ingestions.publish': 'Publicó una edición',
  'ingestions.reject': 'Rechazó una edición',
  'ingestions.restore': 'Restauró una edición',
  'notifications.create': 'Creó un borrador de notificación',
  'notifications.approve': 'Aprobó una notificación',
  'plan.simulate_plan': 'Simuló el plan',
  'visits.create': 'Registró una visita de campo',
  'visits.add_photo': 'Agregó una foto a una visita',
  'visits.photo_view': 'Vio una foto de visita',
  'visits.deactivate': 'Anuló una visita',
  'visits.assign_zone': 'Asignó zona a un funcionario de campo',
  'consent.record': 'Registró un consentimiento (Ley 1581)',
  'reports.zone_pdf': 'Descargó el reporte PDF de una zona',
  'reports.all_zones_pdf': 'Descargó el reporte PDF de todas las zonas',
  'audit_log.export': 'Exportó la bitácora',
  'users.create': 'Creó un usuario',
  'users.set_role': 'Cambió el rol de un usuario',
  'users.deactivate': 'Desactivó un usuario',
  'users.restore': 'Reactivó un usuario',
  'users.set_password': 'Cambió la contraseña de un usuario',
  'auth.sign_in': 'Inició sesión',
  'auth.sign_out': 'Cerró sesión',
};

const ROLE_LABEL: Record<string, string> = {
  admin: 'Admin',
  planner: 'Prevención',
  field: 'Campo',
  planificador: 'Prevención',
  campo: 'Campo',
};

const ACTION_GROUPS = [
  { value: '', label: 'Todas' },
  { value: 'ingestions.', label: 'Datos (ediciones)' },
  { value: 'users.', label: 'Usuarios' },
  { value: 'auth.', label: 'Inicios de sesión' },
  { value: 'visits.', label: 'Visitas de campo' },
  { value: 'consent.', label: 'Consentimientos' },
  { value: 'notifications.', label: 'Notificaciones' },
  { value: 'reports.', label: 'Reportes' },
];

type AuditItem = NonNullable<ReturnType<typeof useAuditLog>['data']>['pages'][number]['items'][number];

const COLUMNS: TableColumnsType<AuditItem> = [
  { title: 'Fecha (Bogotá)', dataIndex: 'createdAt', width: 145, render: formatDateTime },
  {
    title: 'Quién',
    key: 'actor',
    render: (_, item) => (
      <>
        {item.actorEmail ?? (item.actorId === 'anonymous' ? 'Sin sesión' : item.actorId)}
        {item.actorRole && (
          <span className={`${styles.muted} ${styles.block}`}>
            {ROLE_LABEL[item.actorRole] ?? item.actorRole}
          </span>
        )}
      </>
    ),
  },
  {
    title: 'Acción',
    key: 'action',
    render: (_, item) => (
      <>
        {ACTION_LABEL[item.action] ?? item.action}
        <span className={`${styles.code} ${styles.block}`}>{item.action}</span>
      </>
    ),
  },
  {
    title: 'Sobre',
    key: 'entity',
    render: (_, item) => (item.entityType ? `${item.entityType} ${item.entityId ?? ''}` : '—'),
  },
  {
    title: 'Resultado',
    key: 'outcome',
    render: (_, item) =>
      item.outcome === 'failure' ? (
        <Tag color="error">
          Fallido{typeof item.details?.status === 'number' ? ` (${item.details.status})` : ''}
        </Tag>
      ) : (
        <Tag color="success">Exitoso</Tag>
      ),
  },
];

export default function AuditLogPage() {
  const [filters, setFilters] = useState<AuditFilters>({});
  const query = useAuditLog(filters);
  const items = query.data?.pages.flatMap((page) => page.items) ?? [];
  const set = (key: keyof AuditFilters, value: string) =>
    setFilters((previous) => ({
      ...previous,
      [key]:
        value === '' ? undefined : key === 'from' || key === 'to' ? new Date(value).toISOString() : value,
    }));

  return (
    <PageContainer>
      <PageHeader
        title="Bitácora de auditoría"
        description="Acciones de administración, prevención y campo. Los registros no se pueden editar ni borrar; no guardan contraseñas, contactos ni textos escritos por las personas."
        actions={
          <a className={styles.downloadLink} href={auditCsvUrl(filters)} download>
            <DownloadOutlined aria-hidden />
            Exportar CSV
          </a>
        }
      />
      <OperationsSection title="Acciones registradas">
        <form
          className={styles.filterBar}
          onSubmit={(event) => event.preventDefault()}
          aria-label="Filtros de la bitácora"
        >
          <label className={styles.field} htmlFor="audit-action">
            Tipo de acción
            <Select
              id="audit-action"
              value={filters.action ?? ''}
              options={ACTION_GROUPS}
              onChange={(value) => set('action', value)}
            />
          </label>
          <label className={styles.field} htmlFor="audit-outcome">
            Resultado
            <Select
              id="audit-outcome"
              value={filters.outcome ?? ''}
              options={[
                { value: '', label: 'Todos' },
                { value: 'success', label: 'Exitoso' },
                { value: 'failure', label: 'Fallido' },
              ]}
              onChange={(value) => set('outcome', value)}
            />
          </label>
          <label className={styles.field} htmlFor="audit-from">
            Desde
            <Input
              id="audit-from"
              type="datetime-local"
              onChange={(event) => set('from', event.target.value)}
            />
          </label>
          <label className={styles.field} htmlFor="audit-to">
            Hasta
            <Input id="audit-to" type="datetime-local" onChange={(event) => set('to', event.target.value)} />
          </label>
        </form>
        {query.isPending ? (
          <Loading />
        ) : query.isError ? (
          <div className={styles.body}>
            <ErrorNotice error={query.error} />
          </div>
        ) : (
          <Table
            aria-label="Acciones registradas, de la más reciente a la más antigua"
            rowKey="id"
            size="small"
            columns={COLUMNS}
            dataSource={items}
            pagination={false}
            scroll={{ x: 780 }}
            locale={{ emptyText: 'No hay acciones con estos filtros.' }}
          />
        )}
        {query.hasNextPage && (
          <div className={styles.body}>
            <Button loading={query.isFetchingNextPage} onClick={() => void query.fetchNextPage()}>
              Cargar más
            </Button>
          </div>
        )}
      </OperationsSection>
    </PageContainer>
  );
}
