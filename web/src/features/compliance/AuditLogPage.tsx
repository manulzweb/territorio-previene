import { useState } from 'react';
import { type AuditFilters, auditCsvUrl, useAuditLog } from './api';
import { Button, Card, ErrorNotice, Field, Loading, PageHeader } from './ui';
import { buttonClass, formatDateTime, inputClass } from './styles';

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

/** Admin view: who did what and when (append-only audit log). */
export default function AuditLogPage() {
  const [filters, setFilters] = useState<AuditFilters>({});
  const q = useAuditLog(filters);
  const items = q.data?.pages.flatMap((p) => p.items) ?? [];
  const set = (k: keyof AuditFilters, v: string) =>
    setFilters((f) => ({
      ...f,
      [k]: v === '' ? undefined : k === 'from' || k === 'to' ? new Date(v).toISOString() : v,
    }));

  return (
    <div className="mx-auto max-w-6xl p-4">
      <PageHeader
        title="Bitácora de auditoría"
        subtitle="Acciones de administración, prevención y campo. Los registros no se pueden editar ni borrar; no guardan contraseñas, contactos ni textos escritos por las personas."
        actions={
          <a className={buttonClass('secondary')} href={auditCsvUrl(filters)} download>
            Exportar CSV
          </a>
        }
      />
      <Card className="mb-4">
        <form
          className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
          onSubmit={(e) => e.preventDefault()}
          aria-label="Filtros de la bitácora"
        >
          <Field label="Tipo de acción" htmlFor="audit-action">
            <select id="audit-action" className={inputClass} onChange={(e) => set('action', e.target.value)}>
              {ACTION_GROUPS.map((g) => (
                <option key={g.value} value={g.value}>
                  {g.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Resultado" htmlFor="audit-outcome">
            <select
              id="audit-outcome"
              className={inputClass}
              onChange={(e) => set('outcome', e.target.value)}
            >
              <option value="">Todos</option>
              <option value="success">Exitoso</option>
              <option value="failure">Fallido</option>
            </select>
          </Field>
          <Field label="Desde" htmlFor="audit-from">
            <input
              id="audit-from"
              type="datetime-local"
              className={inputClass}
              onChange={(e) => set('from', e.target.value)}
            />
          </Field>
          <Field label="Hasta" htmlFor="audit-to">
            <input
              id="audit-to"
              type="datetime-local"
              className={inputClass}
              onChange={(e) => set('to', e.target.value)}
            />
          </Field>
        </form>
      </Card>

      {q.isPending ? (
        <Loading />
      ) : q.isError ? (
        <ErrorNotice error={q.error} />
      ) : items.length === 0 ? (
        <p className="py-6 text-center text-sm text-slate-500">No hay acciones con estos filtros.</p>
      ) : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full min-w-[720px] text-left text-sm">
            <caption className="sr-only">Acciones registradas, de la más reciente a la más antigua</caption>
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-600">
              <tr>
                <th scope="col" className="px-3 py-2">
                  Fecha (Bogotá)
                </th>
                <th scope="col" className="px-3 py-2">
                  Quién
                </th>
                <th scope="col" className="px-3 py-2">
                  Acción
                </th>
                <th scope="col" className="px-3 py-2">
                  Sobre
                </th>
                <th scope="col" className="px-3 py-2">
                  Resultado
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((i) => (
                <tr key={i.id} className="align-top">
                  <td className="whitespace-nowrap px-3 py-2 text-slate-700">
                    {formatDateTime(i.createdAt)}
                  </td>
                  <td className="px-3 py-2">
                    <div className="text-slate-900">
                      {i.actorEmail ?? (i.actorId === 'anonymous' ? 'Sin sesión' : i.actorId)}
                    </div>
                    {i.actorRole && (
                      <div className="text-xs text-slate-500">{ROLE_LABEL[i.actorRole] ?? i.actorRole}</div>
                    )}
                  </td>
                  <td className="px-3 py-2">
                    <div className="text-slate-900">{ACTION_LABEL[i.action] ?? i.action}</div>
                    <div className="font-mono text-xs text-slate-500">{i.action}</div>
                  </td>
                  <td className="px-3 py-2 font-mono text-xs text-slate-700">
                    {i.entityType ? `${i.entityType} ${i.entityId ?? ''}` : '—'}
                  </td>
                  <td className="px-3 py-2">
                    {i.outcome === 'failure' ? (
                      <span className="rounded bg-red-100 px-2 py-0.5 text-xs font-medium text-red-800">
                        Fallido{typeof i.details?.status === 'number' ? ` (${i.details.status})` : ''}
                      </span>
                    ) : (
                      <span className="rounded bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-800">
                        Exitoso
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
      {q.hasNextPage && (
        <div className="mt-4 flex justify-center">
          <Button variant="secondary" disabled={q.isFetchingNextPage} onClick={() => void q.fetchNextPage()}>
            {q.isFetchingNextPage ? 'Cargando…' : 'Cargar más'}
          </Button>
        </div>
      )}
    </div>
  );
}
