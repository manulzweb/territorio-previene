import { EnvironmentOutlined, QrcodeOutlined } from '@ant-design/icons';
import { useQuery } from '@tanstack/react-query';
import { useNavigate, useSearch } from '@tanstack/react-router';
import { Alert, Button, Empty, Input, Select, Tabs } from 'antd';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ApiError } from '@/lib/api/client';
import { RiskBadge } from '@/ui/RiskBadge';
import { LoadingState } from '@/ui/states';
import { type StructuralState, type Visit, useMyAssignment, useRecordVisit, visitsQuery } from './api';
import { ConsentCapture } from './ConsentCapture';
import { formatDateTime } from './styles';
import { useGeolocation } from './useGeolocation';
import styles from './FieldVisitsPage.module.css';

const MAX_PHOTOS = 3;
const MAX_PHOTO_MB = 5;
const STATES = [
  { value: '', label: 'Sin registrar' },
  { value: 'good', label: 'Bueno' },
  { value: 'fair', label: 'Regular' },
  { value: 'poor', label: 'Malo' },
  { value: 'unknown', label: 'No se pudo observar' },
] satisfies Array<{ value: StructuralState | ''; label: string }>;

function ErrorAlert({ error }: { error: unknown }) {
  const message = error instanceof Error ? error.message : 'No se pudo completar la operación.';
  return <Alert type="error" title={message} showIcon />;
}

function VisitList({
  visits,
  label,
  onRecord,
}: {
  visits: Visit[];
  label: string;
  onRecord: (visit: Visit) => void;
}) {
  return (
    <ol className={styles.visits} aria-label={label}>
      {visits.map((visit) => (
        <li key={visit.id}>
          <div className={styles.visitIdentity}>
            <div className={styles.visitName}>
              <strong>{visit.propertyId}</strong>
              {visit.level && <RiskBadge level={visit.level} />}
            </div>
            <p>{[visit.approxAddress, visit.neighborhood].filter(Boolean).join(' · ')}</p>
            <p>
              {visit.status === 'done' && visit.visitedAt
                ? `Visitada ${formatDateTime(visit.visitedAt)}`
                : visit.reason}
            </p>
            {visit.locationMismatch && <p className={styles.warning}>Ubicación lejos del inmueble</p>}
          </div>
          {visit.status === 'pending' && (
            <Button
              id={`record-${visit.id}`}
              type="primary"
              onClick={() => onRecord(visit)}
              aria-label={`Registrar visita a ${visit.propertyId}`}
            >
              Registrar
            </Button>
          )}
        </li>
      ))}
    </ol>
  );
}

/** Field officer home: assigned zone and mobile visit recording. */
export default function FieldVisitsPage() {
  const assignment = useMyAssignment();
  const [tab, setTab] = useState<'pending' | 'done'>('pending');
  const visits = useQuery({ ...visitsQuery(tab), enabled: !!assignment.data?.zoneId });
  const [selected, setSelected] = useState<Visit | null>(null);
  const returnTo = useRef<string | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const scanning = new URLSearchParams(window.location.search).has('property');

  useEffect(() => {
    if (selected || !returnTo.current) return;
    const trigger = document.getElementById(returnTo.current);
    (trigger ?? heading.current)?.focus();
    returnTo.current = null;
  }, [selected]);

  if (selected) {
    return <RecordVisit visit={selected} onClose={() => setSelected(null)} />;
  }

  function renderVisits(): ReactNode {
    if (visits.isPending) return <LoadingState label="Cargando visitas…" />;
    if (visits.isError) return <ErrorAlert error={visits.error} />;
    if (visits.data.length === 0) {
      return (
        <Empty
          image={Empty.PRESENTED_IMAGE_SIMPLE}
          description={
            tab === 'pending' ? 'No tiene visitas pendientes en su zona.' : 'Aún no ha registrado visitas.'
          }
        />
      );
    }
    return (
      <VisitList
        visits={visits.data}
        label={tab === 'pending' ? 'Visitas pendientes por prioridad' : 'Visitas realizadas'}
        onRecord={(visit) => {
          returnTo.current = `record-${visit.id}`;
          setSelected(visit);
        }}
      />
    );
  }

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div>
          <h1 ref={heading} tabIndex={-1}>
            Visitas de campo
          </h1>
          {assignment.data?.zoneId && (
            <p>Zona {assignment.data.zoneId}. Visitas ordenadas por prioridad de riesgo.</p>
          )}
        </div>
        <div className={styles.headerLinks}>
          <a className={styles.mapLink} href="/field/scan">
            <QrcodeOutlined aria-hidden /> Escanear QR
          </a>
          <a className={styles.mapLink} href="/field/map">
            <EnvironmentOutlined aria-hidden /> Ver mapa de campo
          </a>
        </div>
      </header>
      {scanning && assignment.data?.zoneId && <ScannedProperty onOpen={setSelected} />}
      {assignment.isPending ? (
        <LoadingState label="Cargando la zona asignada…" />
      ) : assignment.isError ? (
        <ErrorAlert error={assignment.error} />
      ) : !assignment.data.zoneId ? (
        <Alert
          type="warning"
          title="Aún no tiene una zona asignada."
          description="Pida a planeación que le asigne una."
          showIcon
        />
      ) : (
        <Tabs
          activeKey={tab}
          onChange={(key) => setTab(key === 'done' ? 'done' : 'pending')}
          items={[
            { key: 'pending', label: 'Pendientes', children: tab === 'pending' && renderVisits() },
            { key: 'done', label: 'Realizadas', children: tab === 'done' && renderVisits() },
          ]}
        />
      )}
    </div>
  );
}

/** `?property=` comes from scanning a property QR label: open that property's visit form, or explain why not. */
function ScannedProperty({ onOpen }: { onOpen: (visit: Visit) => void }) {
  const { property }: { property?: string } = useSearch({ strict: false });
  const navigate = useNavigate();
  const pending = useQuery({ ...visitsQuery('pending'), enabled: !!property });
  const match = property
    ? pending.data?.find((v) => v.propertyId.toUpperCase() === property.toUpperCase())
    : undefined;
  useEffect(() => {
    if (!match) return;
    onOpen(match);
    void navigate({ to: '/field', search: {}, replace: true });
  }, [match, onOpen, navigate]);
  if (pending.isError) return <ErrorAlert error={pending.error} />;
  if (!property || !pending.data || match) return null;
  return (
    <Alert
      type="warning"
      showIcon
      title={`El inmueble ${property} no está entre sus visitas pendientes: ya tiene visita o es de otra zona.`}
      action={
        <a href="/field/scan">
          <Button size="small">Escanear otro</Button>
        </a>
      }
    />
  );
}

function RecordVisit({ visit, onClose }: { visit: Visit; onClose: () => void }) {
  const geo = useGeolocation();
  const save = useRecordVisit();
  const [state, setState] = useState<StructuralState | ''>('');
  const [notes, setNotes] = useState('');
  const [photos, setPhotos] = useState<File[]>([]);
  const [photoError, setPhotoError] = useState<string>();
  const position = geo.state.status === 'ready' ? geo.state.position : null;
  const heading = useRef<HTMLHeadingElement>(null);
  const saved = save.isSuccess;

  useEffect(() => {
    heading.current?.focus();
  }, [saved]);

  function pickPhotos(list: FileList | null) {
    const files = Array.from(list ?? []);
    const tooBig = files.find((file) => file.size > MAX_PHOTO_MB * 1024 * 1024);
    if (tooBig) return setPhotoError(`${tooBig.name} supera ${MAX_PHOTO_MB} MB.`);
    if (files.length > MAX_PHOTOS) return setPhotoError(`Máximo ${MAX_PHOTOS} fotos por visita.`);
    setPhotoError(undefined);
    setPhotos(files);
  }

  if (save.isSuccess) {
    const recorded = save.data.visit;
    return (
      <div className={styles.page}>
        <header className={styles.header}>
          <h1 ref={heading} tabIndex={-1}>
            Visita registrada · {recorded.propertyId}
          </h1>
        </header>
        <Alert
          showIcon
          type={recorded.locationMismatch ? 'warning' : 'success'}
          title={
            recorded.locationMismatch
              ? `La ubicación quedó a ${recorded.distanceToPropertyM} m del inmueble. Planeación la revisará.`
              : `Ubicación verificada a ${recorded.distanceToPropertyM ?? '—'} m del inmueble.`
          }
        />
        {save.data.failedPhotos.length > 0 && (
          <Alert
            type="warning"
            title={`No se guardaron estas fotos: ${save.data.failedPhotos.join('; ')}`}
            showIcon
          />
        )}
        <section className={styles.section}>
          <h2>Autorización de mensajes preventivos</h2>
          <ConsentCapture propertyId={recorded.propertyId} visitId={recorded.id} />
        </section>
        <Button onClick={onClose}>Volver a la agenda</Button>
      </div>
    );
  }

  const blocked = save.error instanceof ApiError && save.error.status === 403;
  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div>
          <h1 ref={heading} tabIndex={-1}>
            Visita a {visit.propertyId}
          </h1>
          <p>{[visit.approxAddress, visit.neighborhood, visit.reason].filter(Boolean).join(' · ')}</p>
        </div>
      </header>
      <form
        className={styles.form}
        onSubmit={(event) => {
          event.preventDefault();
          if (!position) return;
          save.mutate({
            visit: {
              propertyId: visit.propertyId,
              lat: position.lat,
              lon: position.lon,
              accuracyM: position.accuracyM,
              visitedAt: position.capturedAt,
              ...(state ? { observedStructuralState: state } : {}),
              ...(notes.trim() ? { notes: notes.trim() } : {}),
            },
            photos,
          });
        }}
      >
        <section className={styles.section}>
          <h2>1. Ubicación</h2>
          {position ? (
            <Alert
              type="success"
              title={`Ubicación capturada (precisión ±${Math.round(position.accuracyM)} m).`}
              showIcon
            />
          ) : geo.state.status === 'error' ? (
            <Alert type="error" title={geo.state.message} showIcon />
          ) : (
            <p>Capture la ubicación frente al inmueble. Es obligatoria.</p>
          )}
          <Button block loading={geo.state.status === 'locating'} onClick={geo.locate}>
            {geo.state.status === 'locating'
              ? 'Obteniendo ubicación…'
              : position
                ? 'Capturar de nuevo'
                : 'Capturar ubicación'}
          </Button>
        </section>

        <section className={styles.section}>
          <h2>2. Observación</h2>
          <div className={styles.field}>
            <label htmlFor="visit-state">Estado estructural observado</label>
            <Select id="visit-state" value={state} options={STATES} onChange={setState} size="large" />
          </div>
          <div className={styles.field}>
            <label htmlFor="visit-notes">Notas</label>
            <Input.TextArea
              id="visit-notes"
              aria-describedby="visit-notes-hint"
              rows={4}
              maxLength={2000}
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
            />
            <p id="visit-notes-hint">
              Describa lo observado en la vivienda. No escriba nombres ni teléfonos.
            </p>
          </div>
        </section>

        <section className={styles.section}>
          <h2>3. Fotos (opcional)</h2>
          <div className={styles.field}>
            <label htmlFor="visit-photos">Hasta {MAX_PHOTOS} fotos de la vivienda</label>
            <Input
              id="visit-photos"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              capture="environment"
              multiple
              aria-describedby="visit-photos-hint"
              onChange={(event) => pickPhotos(event.target.files)}
            />
            <p id="visit-photos-hint">
              Se eliminan los metadatos (EXIF) antes de guardarlas. Evite fotografiar a personas.
            </p>
          </div>
          {photoError && <Alert type="error" title={photoError} showIcon />}
          {photos.length > 0 && <p>{photos.length} foto(s) seleccionada(s).</p>}
        </section>

        {save.isError &&
          (blocked ? (
            <Alert type="error" title="El inmueble no pertenece a su zona asignada." showIcon />
          ) : (
            <ErrorAlert error={save.error} />
          ))}
        <div className={styles.actions}>
          <Button onClick={onClose}>Cancelar</Button>
          <Button type="primary" htmlType="submit" disabled={!position} loading={save.isPending}>
            Guardar visita
          </Button>
        </div>
      </form>
    </div>
  );
}
