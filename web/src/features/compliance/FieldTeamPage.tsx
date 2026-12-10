import { Alert, Button, Select, Space } from 'antd';
import { useState } from 'react';
import { PageContainer } from '@/app/Shell';
import styles from '@/features/admin/Operations.module.css';
import { OperationsSection } from '@/features/admin/OperationsSection';
import { PageHeader } from '@/ui/PageHeader';
import {
  type Visit,
  useAssignZone,
  useDeactivateVisit,
  useFieldUsers,
  useZones,
  visitPhotoUrl,
  visitsQuery,
} from './api';
import { ErrorNotice, LevelBadge, Loading } from './ui';
import { formatDateTime } from './styles';
import { useQuery } from '@tanstack/react-query';

const STATE_LABEL = { good: 'Bueno', fair: 'Regular', poor: 'Malo', unknown: 'No se pudo ver' } as const;

/** Planner view: assign zones to field officers and review recorded visits with photo and location. */
export default function FieldTeamPage() {
  const users = useFieldUsers();
  const zones = useZones();
  const assign = useAssignZone();
  const [zoneFilter, setZoneFilter] = useState('');
  const visits = useQuery(visitsQuery('done', zoneFilter || undefined));
  const deactivate = useDeactivateVisit();

  return (
    <PageContainer>
      <PageHeader
        title="Equipo de campo"
        description="Asigne una zona a cada persona del equipo de campo y revise las visitas que van registrando."
      />
      <div className={styles.split}>
        <OperationsSection title="¿Quién visita cada zona?">
          <div className={styles.body}>
            {users.isPending || zones.isPending ? (
              <Loading />
            ) : users.isError ? (
              <ErrorNotice error={users.error} />
            ) : users.data.length === 0 ? (
              <p className={styles.muted}>
                Aún no hay personas en el equipo de campo. Pida al administrador que las agregue.
              </p>
            ) : (
              <ul className={styles.rows}>
                {users.data.map((u) => (
                  <li key={u.id} className={styles.field}>
                    <label htmlFor={`zone-${u.id}`}>
                      <strong>{u.name ?? u.email}</strong>
                      {u.name && <span className={`${styles.block} ${styles.muted}`}>{u.email}</span>}
                    </label>
                    <Select
                      id={`zone-${u.id}`}
                      value={u.zoneId ?? ''}
                      disabled={assign.isPending || zones.isError}
                      options={[
                        { value: '', label: 'Elija una zona…', disabled: true },
                        ...(zones.data ?? []).map((zone) => ({
                          value: zone.zoneId,
                          label: zone.zoneName ?? zone.zoneId,
                        })),
                      ]}
                      onChange={(zoneId) => assign.mutate({ userId: u.id, zoneId })}
                    />
                  </li>
                ))}
              </ul>
            )}
            {assign.isError && <ErrorNotice error={assign.error} />}
          </div>
        </OperationsSection>

        <OperationsSection
          title="Visitas hechas"
          actions={
            <label className={styles.field} htmlFor="visit-zone">
              Zona
              <Select
                id="visit-zone"
                value={zoneFilter}
                onChange={setZoneFilter}
                options={[
                  { value: '', label: 'Todas' },
                  ...(zones.data ?? []).map((zone) => ({
                    value: zone.zoneId,
                    label: zone.zoneName ?? zone.zoneId,
                  })),
                ]}
              />
            </label>
          }
        >
          <div className={styles.body}>
            {visits.isPending ? (
              <Loading />
            ) : visits.isError ? (
              <ErrorNotice error={visits.error} />
            ) : visits.data.length === 0 ? (
              <p className={styles.muted}>
                Aún no hay visitas. Cuando el equipo de campo registre una, la verá aquí con su ubicación y
                fotos.
              </p>
            ) : (
              <ul className={styles.rows}>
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
          </div>
        </OperationsSection>
      </div>
    </PageContainer>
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
    <li>
      <Space wrap>
        <strong>{v.approxAddress ?? v.propertyId}</strong>
        <LevelBadge level={v.level} />
        <span className={styles.code}>{v.visitedAt ? formatDateTime(v.visitedAt) : ''}</span>
      </Space>
      <p>
        {[v.neighborhood, `Código ${v.propertyId}`].filter(Boolean).join(' · ')}
        {v.observedStructuralState && <> · Estado de la vivienda: {STATE_LABEL[v.observedStructuralState]}</>}
      </p>
      {v.notes && <p>“{v.notes}”</p>}
      <p className={styles.muted}>Registrada a {v.distanceToPropertyM ?? '—'} m de la vivienda</p>
      <Space orientation="vertical">
        {v.locationMismatch && (
          <Alert
            type="warning"
            showIcon
            title="La visita se registró lejos de la vivienda: confírmela con la persona que la hizo."
          />
        )}
        {!!v.photoIds?.length && (
          <Space wrap>
            {v.photoIds.map((photo, index) => (
              <a key={photo} href={visitPhotoUrl(v.id, photo)} target="_blank" rel="noreferrer">
                <img
                  src={visitPhotoUrl(v.id, photo)}
                  alt={`Foto ${index + 1} de la visita a ${v.propertyId}`}
                  className={styles.visitPhoto}
                  loading="lazy"
                />
              </a>
            ))}
          </Space>
        )}
        <Button danger disabled={busy} onClick={onDeactivate}>
          Anular visita
        </Button>
      </Space>
    </li>
  );
}
