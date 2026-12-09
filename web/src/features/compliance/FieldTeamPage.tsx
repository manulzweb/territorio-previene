import { useState } from 'react';
import {
  type Visit,
  useAssignZone,
  useDeactivateVisit,
  useFieldUsers,
  useZones,
  visitPhotoUrl,
  visitsQuery,
} from './api';
import { Button, Card, ErrorNotice, LevelBadge, Loading, Notice, PageHeader } from './ui';
import { formatDateTime, inputClass } from './styles';
import { useQuery } from '@tanstack/react-query';

const STATE_LABEL = { good: 'Bueno', fair: 'Regular', poor: 'Malo', unknown: 'No se pudo observar' } as const;

/** Planner view: assign zones to field officers and review recorded visits with photo and location. */
export default function FieldTeamPage() {
  const users = useFieldUsers();
  const zones = useZones();
  const assign = useAssignZone();
  const [zoneFilter, setZoneFilter] = useState('');
  const visits = useQuery(visitsQuery('done', zoneFilter || undefined));
  const deactivate = useDeactivateVisit();

  return (
    <div className="mx-auto max-w-6xl p-4">
      <PageHeader
        title="Equipo de campo"
        subtitle="Cada funcionario de campo trabaja una zona. Las visitas guardan la ubicación del dispositivo y hasta tres fotos sin metadatos."
      />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <Card>
          <h2 className="mb-3 text-lg font-semibold text-slate-900">Asignación de zonas</h2>
          {users.isPending || zones.isPending ? (
            <Loading />
          ) : users.isError ? (
            <ErrorNotice error={users.error} />
          ) : users.data.length === 0 ? (
            <p className="text-sm text-slate-500">No hay usuarios con rol de campo activos.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {users.data.map((u) => (
                <li key={u.id} className="flex flex-col gap-1 py-2">
                  <label htmlFor={`zone-${u.id}`} className="text-sm font-medium text-slate-800">
                    {u.name ?? u.email}
                  </label>
                  <select
                    id={`zone-${u.id}`}
                    className={inputClass}
                    value={u.zoneId ?? ''}
                    disabled={assign.isPending}
                    onChange={(e) =>
                      e.target.value && assign.mutate({ userId: u.id, zoneId: e.target.value })
                    }
                  >
                    <option value="">Sin zona</option>
                    {(zones.data ?? []).map((z) => (
                      <option key={z.zoneId} value={z.zoneId}>
                        {z.zoneId} · {z.zoneName ?? ''}
                      </option>
                    ))}
                  </select>
                </li>
              ))}
            </ul>
          )}
          {assign.isError && <ErrorNotice error={assign.error} />}
        </Card>

        <Card>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold text-slate-900">Visitas registradas</h2>
            <label className="flex items-center gap-2 text-sm text-slate-700">
              Zona
              <select
                className={inputClass}
                value={zoneFilter}
                onChange={(e) => setZoneFilter(e.target.value)}
              >
                <option value="">Todas</option>
                {(zones.data ?? []).map((z) => (
                  <option key={z.zoneId} value={z.zoneId}>
                    {z.zoneId}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {visits.isPending ? (
            <Loading />
          ) : visits.isError ? (
            <ErrorNotice error={visits.error} />
          ) : visits.data.length === 0 ? (
            <p className="text-sm text-slate-500">Aún no hay visitas registradas.</p>
          ) : (
            <ul className="flex flex-col gap-3">
              {visits.data.map((v) => (
                <VisitCard
                  key={v.id}
                  visit={v}
                  onDeactivate={() => deactivate.mutate(v.id)}
                  busy={deactivate.isPending}
                />
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}

function VisitCard({
  visit: v,
  onDeactivate,
  busy,
}: {
  visit: Visit;
  onDeactivate: () => void;
  busy: boolean;
}) {
  return (
    <li className="rounded-md border border-slate-200 p-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-mono text-sm font-semibold text-slate-900">{v.propertyId}</span>
        <LevelBadge level={v.level} />
        <span className="text-xs text-slate-500">{v.visitedAt ? formatDateTime(v.visitedAt) : ''}</span>
      </div>
      <p className="mt-1 text-sm text-slate-700">
        {v.neighborhood} · {v.approxAddress}
        {v.observedStructuralState && <> · Estado observado: {STATE_LABEL[v.observedStructuralState]}</>}
      </p>
      {v.notes && <p className="mt-1 text-sm text-slate-800">“{v.notes}”</p>}
      <p className="mt-1 text-xs text-slate-600">
        Ubicación: a {v.distanceToPropertyM ?? '—'} m del inmueble
        {v.accuracyM !== undefined && <> (precisión ±{Math.round(v.accuracyM)} m)</>}
      </p>
      {v.locationMismatch && (
        <div className="mt-2">
          <Notice tone="warning">
            La ubicación capturada está lejos del inmueble: confirme la visita con el funcionario.
          </Notice>
        </div>
      )}
      {!!v.photoIds?.length && (
        <div className="mt-2 flex flex-wrap gap-2">
          {v.photoIds.map((p, i) => (
            <a key={p} href={visitPhotoUrl(v.id, p)} target="_blank" rel="noreferrer">
              <img
                src={visitPhotoUrl(v.id, p)}
                alt={`Foto ${i + 1} de la visita a ${v.propertyId}`}
                className="h-20 w-20 rounded object-cover"
                loading="lazy"
              />
            </a>
          ))}
        </div>
      )}
      <div className="mt-2">
        <Button variant="danger" disabled={busy} onClick={onDeactivate}>
          Anular visita
        </Button>
      </div>
    </li>
  );
}
