import {
  CameraOutlined,
  CheckCircleFilled,
  EnvironmentOutlined,
  QrcodeOutlined,
  RightOutlined,
} from '@ant-design/icons';
import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate, useSearch } from '@tanstack/react-router';
import { Alert, Button, Empty, Input, Tabs } from 'antd';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ApiError } from '@/lib/api/client';
import { RiskBadge } from '@/ui/RiskBadge';
import { LoadingState } from '@/ui/states';
import {
  type StructuralState,
  type Visit,
  useMyAssignment,
  useRecordVisit,
  useZones,
  visitsQuery,
} from './api';
import { ConsentCapture } from './ConsentCapture';
import { formatDateTime } from './styles';
import { useGeolocation } from './useGeolocation';
import styles from './FieldVisitsPage.module.css';

const MAX_PHOTOS = 3;
const MAX_PHOTO_MB = 5;
const STATES = [
  { value: 'good', label: 'Bueno' },
  { value: 'fair', label: 'Regular' },
  { value: 'poor', label: 'Malo' },
  { value: 'unknown', label: 'No se pudo ver' },
] satisfies Array<{ value: StructuralState; label: string }>;

/** The API reason repeats the level when it is the only motive; the badge already says it. */
function plainReason(reason: string): string | null {
  if (/^Inmueble en nivel/i.test(reason)) return null;
  if (/imputado/i.test(reason)) return 'Faltan datos de la vivienda: confírmelos en la visita.';
  if (/sin visita/i.test(reason)) return 'Construcción nueva que nadie ha visitado.';
  return reason;
}

function directionsUrl(visit: Visit): string | null {
  if (visit.lat == null || visit.lon == null) return null;
  return `https://www.google.com/maps/dir/?api=1&destination=${visit.lat},${visit.lon}`;
}

function ErrorAlert({ error }: { error: unknown }) {
  const message = error instanceof Error ? error.message : 'No se pudo completar la operación.';
  return <Alert type="error" title={message} showIcon />;
}

function VisitCard({ visit, onRecord }: { visit: Visit; onRecord: (visit: Visit) => void }) {
  const reason = visit.status === 'pending' ? plainReason(visit.reason) : null;
  const directions = visit.status === 'pending' ? directionsUrl(visit) : null;
  const body = (
    <>
      <span className={styles.visitName}>
        <strong>{visit.approxAddress ?? `Vivienda ${visit.propertyId}`}</strong>
        {visit.level && <RiskBadge level={visit.level} />}
      </span>
      <span className={styles.visitMeta}>
        {[visit.neighborhood, `Código ${visit.propertyId}`].filter(Boolean).join(' · ')}
      </span>
      {reason && <span className={styles.visitReason}>{reason}</span>}
      {visit.status === 'done' && visit.visitedAt && (
        <span className={styles.visitMeta}>Visitada el {formatDateTime(visit.visitedAt)}</span>
      )}
      {visit.locationMismatch && (
        <span className={styles.warning}>La ubicación quedó lejos de la vivienda</span>
      )}
    </>
  );
  return (
    <li className={styles.visit}>
      {visit.status === 'pending' ? (
        <button
          type="button"
          id={`record-${visit.id}`}
          className={styles.visitButton}
          onClick={() => onRecord(visit)}
        >
          {body}
          <span className={styles.visitCta}>
            Registrar visita <RightOutlined aria-hidden />
          </span>
        </button>
      ) : (
        <div className={styles.visitButton}>{body}</div>
      )}
      {directions && (
        <a className={styles.directions} href={directions} target="_blank" rel="noopener noreferrer">
          <EnvironmentOutlined aria-hidden /> Cómo llegar
          <span className={styles.visuallyHidden}> a {visit.approxAddress ?? visit.propertyId}</span>
        </a>
      )}
    </li>
  );
}

/** Field officer home: assigned zone, progress and one-tap visit recording. */
export default function FieldVisitsPage() {
  const assignment = useMyAssignment();
  const zoneId = assignment.data?.zoneId;
  const zones = useZones();
  const zoneName = zones.data?.find((z) => z.zoneId === zoneId)?.zoneName;
  const [tab, setTab] = useState<'pending' | 'done'>('pending');
  const pending = useQuery({ ...visitsQuery('pending'), enabled: !!zoneId });
  const done = useQuery({ ...visitsQuery('done'), enabled: !!zoneId });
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
    const next = (pending.data ?? []).find((v) => v.status === 'pending' && v.id !== selected.id) ?? null;
    return (
      <RecordVisit
        key={selected.id}
        visit={selected}
        next={next}
        onNext={next ? () => setSelected(next) : undefined}
        onClose={() => setSelected(null)}
      />
    );
  }

  const visits = tab === 'pending' ? pending : done;
  function renderVisits(): ReactNode {
    if (visits.isPending) return <LoadingState label="Cargando sus visitas…" />;
    if (visits.isError) return <ErrorAlert error={visits.error} />;
    if (visits.data.length === 0) {
      return (
        <Empty
          image={Empty.PRESENTED_IMAGE_SIMPLE}
          description={
            tab === 'pending'
              ? 'No le quedan visitas pendientes. ¡Buen trabajo!'
              : 'Aún no ha registrado visitas. Empiece por la primera de la lista de pendientes.'
          }
        />
      );
    }
    return (
      <ol className={styles.visits} aria-label={tab === 'pending' ? 'Visitas pendientes' : 'Visitas hechas'}>
        {visits.data.map((visit) => (
          <VisitCard
            key={visit.id}
            visit={visit}
            onRecord={(v) => {
              returnTo.current = `record-${v.id}`;
              setSelected(v);
            }}
          />
        ))}
      </ol>
    );
  }

  const pendingCount = pending.data?.length;
  const doneCount = done.data?.length;
  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div>
          <h1 ref={heading} tabIndex={-1}>
            Visitas de campo
          </h1>
          {zoneId && <p>{zoneName ?? 'Su zona asignada'}</p>}
          {zoneId && pendingCount != null && doneCount != null && (
            <p className={styles.progress} aria-live="polite">
              <strong>{pendingCount}</strong> pendientes · <strong>{doneCount}</strong> hechas
            </p>
          )}
        </div>
        {zoneId && (
          <div className={styles.headerLinks}>
            <Link className={styles.mapLink} to="/field/scan">
              <QrcodeOutlined aria-hidden /> Escanear vivienda
            </Link>
            <Link className={styles.mapLink} to="/field/map">
              <EnvironmentOutlined aria-hidden /> Ver en el mapa
            </Link>
          </div>
        )}
      </header>
      {scanning && assignment.data?.zoneId && <ScannedProperty onOpen={setSelected} />}
      {assignment.isPending ? (
        <LoadingState label="Cargando su zona…" />
      ) : assignment.isError ? (
        <ErrorAlert error={assignment.error} />
      ) : !zoneId ? (
        <Alert
          type="info"
          title="Aún no tiene una zona asignada."
          description="Pida a planeación que le asigne una. Cuando la tenga, aquí verá las viviendas por visitar."
          showIcon
        />
      ) : (
        <Tabs
          activeKey={tab}
          onChange={(key) => setTab(key === 'done' ? 'done' : 'pending')}
          items={[
            {
              key: 'pending',
              label: pendingCount != null ? `Pendientes (${pendingCount})` : 'Pendientes',
              children: tab === 'pending' && renderVisits(),
            },
            {
              key: 'done',
              label: doneCount != null ? `Hechas (${doneCount})` : 'Hechas',
              children: tab === 'done' && renderVisits(),
            },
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

function RecordVisit({
  visit,
  next,
  onNext,
  onClose,
}: {
  visit: Visit;
  next: Visit | null;
  onNext?: () => void;
  onClose: () => void;
}) {
  const geo = useGeolocation();
  const { locate } = geo;
  const save = useRecordVisit();
  const [state, setState] = useState<StructuralState | ''>('');
  const [notes, setNotes] = useState('');
  const [photos, setPhotos] = useState<File[]>([]);
  const [photoError, setPhotoError] = useState<string>();
  const position = geo.state.status === 'ready' ? geo.state.position : null;
  const heading = useRef<HTMLHeadingElement>(null);
  const saved = save.isSuccess;

  // Take the location as soon as the visit opens: one less tap for the officer.
  useEffect(() => {
    locate();
  }, [locate]);

  useEffect(() => {
    heading.current?.focus();
  }, [saved]);

  function pickPhotos(list: FileList | null) {
    const files = Array.from(list ?? []);
    const tooBig = files.find((file) => file.size > MAX_PHOTO_MB * 1024 * 1024);
    if (tooBig) return setPhotoError(`La foto ${tooBig.name} pesa más de ${MAX_PHOTO_MB} MB.`);
    if (files.length > MAX_PHOTOS) return setPhotoError(`Puede subir máximo ${MAX_PHOTOS} fotos por visita.`);
    setPhotoError(undefined);
    setPhotos(files);
  }

  const title = visit.approxAddress ?? `Vivienda ${visit.propertyId}`;

  if (save.isSuccess) {
    const recorded = save.data.visit;
    return (
      <div className={styles.page}>
        <header className={styles.header}>
          <div>
            <h1 ref={heading} tabIndex={-1}>
              <CheckCircleFilled aria-hidden className={styles.doneIcon} /> Visita guardada
            </h1>
            <p>{title}</p>
          </div>
        </header>
        {recorded.locationMismatch && (
          <Alert
            showIcon
            type="warning"
            title={`Su ubicación quedó a ${recorded.distanceToPropertyM} m de la vivienda. Planeación la revisará.`}
          />
        )}
        {save.data.failedPhotos.length > 0 && (
          <Alert
            type="warning"
            title={`No se guardaron estas fotos: ${save.data.failedPhotos.join('; ')}`}
            showIcon
          />
        )}
        <section className={styles.section}>
          <h2>¿El hogar acepta recibir avisos de riesgo?</h2>
          <ConsentCapture propertyId={recorded.propertyId} visitId={recorded.id} />
        </section>
        <div className={styles.actions}>
          {onNext && next ? (
            <>
              <Button onClick={onClose}>Volver a la lista</Button>
              <Button type="primary" onClick={onNext}>
                Siguiente visita: {next.approxAddress ?? next.propertyId}
              </Button>
            </>
          ) : (
            <Button type="primary" onClick={onClose}>
              Volver a la lista
            </Button>
          )}
        </div>
      </div>
    );
  }

  const blocked = save.error instanceof ApiError && save.error.status === 403;
  const reason = plainReason(visit.reason);
  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div>
          <h1 ref={heading} tabIndex={-1}>
            Visita a {title}
          </h1>
          <p>{[visit.neighborhood, `Código ${visit.propertyId}`].filter(Boolean).join(' · ')}</p>
          {reason && <p>{reason}</p>}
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
          <h2>1. Su ubicación</h2>
          {position ? (
            <Alert type="success" title="Listo, ya tenemos su ubicación." showIcon />
          ) : geo.state.status === 'error' ? (
            <Alert type="error" title={geo.state.message} showIcon />
          ) : geo.state.status === 'locating' ? (
            <p role="status">Buscando su ubicación…</p>
          ) : null}
          {!position && (
            <p className={styles.hint}>Es obligatoria: confirma que usted estuvo frente a la vivienda.</p>
          )}
          {geo.state.status !== 'locating' && (
            <Button block onClick={locate}>
              {position ? 'Tomar la ubicación de nuevo' : 'Intentar de nuevo'}
            </Button>
          )}
        </section>

        <section className={styles.section}>
          <h2 id="visit-state-label">2. ¿Cómo está la vivienda?</h2>
          <div role="radiogroup" aria-labelledby="visit-state-label" className={styles.choices}>
            {STATES.map((option) => (
              <label key={option.value} className={styles.choice} data-checked={state === option.value}>
                <input
                  type="radio"
                  name="visit-state"
                  value={option.value}
                  checked={state === option.value}
                  onChange={() => setState(option.value)}
                />
                {option.label}
              </label>
            ))}
          </div>
          <div className={styles.field}>
            <label htmlFor="visit-notes">Qué vio (opcional)</label>
            <Input.TextArea
              id="visit-notes"
              aria-describedby="visit-notes-hint"
              rows={3}
              maxLength={2000}
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
            />
            <p id="visit-notes-hint">No escriba nombres ni teléfonos.</p>
          </div>
        </section>

        <section className={styles.section}>
          <h2>3. Fotos (opcional)</h2>
          <div className={styles.field}>
            <label htmlFor="visit-photos" className={styles.photoPicker}>
              <CameraOutlined aria-hidden /> Tomar o elegir fotos (hasta {MAX_PHOTOS})
            </label>
            <input
              id="visit-photos"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              capture="environment"
              multiple
              className={styles.visuallyHidden}
              aria-describedby="visit-photos-hint"
              onChange={(event) => pickPhotos(event.target.files)}
            />
            <p id="visit-photos-hint">Evite fotografiar a las personas.</p>
          </div>
          {photoError && <Alert type="error" title={photoError} showIcon />}
          {photos.length > 0 && (
            <p>{photos.length === 1 ? '1 foto lista.' : `${photos.length} fotos listas.`}</p>
          )}
        </section>

        {save.isError &&
          (blocked ? (
            <Alert type="error" title="Esta vivienda no está en su zona asignada." showIcon />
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
