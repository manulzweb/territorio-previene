import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { ApiError } from '@/shared/api/client';
import { type StructuralState, type Visit, useMyAssignment, useRecordVisit, visitsQuery } from './api';
import { ConsentCapture } from './ConsentCapture';
import { Button, Card, ErrorNotice, Field, LevelBadge, Loading, Notice, PageHeader } from './ui';
import { formatDateTime, inputClass } from './styles';
import { useGeolocation } from './useGeolocation';

const MAX_PHOTOS = 3;
const MAX_PHOTO_MB = 5;
const STATES: Array<{ value: StructuralState; label: string }> = [
  { value: 'good', label: 'Bueno' },
  { value: 'fair', label: 'Regular' },
  { value: 'poor', label: 'Malo' },
  { value: 'unknown', label: 'No se pudo observar' },
];

/** Field officer home (mobile first): pending visits of the assigned zone, recording with GPS, photos and consent. */
export default function FieldVisitsPage() {
  const assignment = useMyAssignment();
  const [tab, setTab] = useState<'pending' | 'done'>('pending');
  const visits = useQuery({ ...visitsQuery(tab), enabled: !!assignment.data?.zoneId });
  const [selected, setSelected] = useState<Visit | null>(null);

  if (assignment.isPending) return <Loading />;
  if (assignment.isError)
    return (
      <div className="p-4">
        <ErrorNotice error={assignment.error} />
      </div>
    );
  if (!assignment.data.zoneId) {
    return (
      <div className="mx-auto max-w-xl p-4">
        <PageHeader title="Visitas de campo" />
        <Notice tone="warning">Aún no tiene una zona asignada. Pida a planeación que le asigne una.</Notice>
      </div>
    );
  }
  if (selected) return <RecordVisit visit={selected} onClose={() => setSelected(null)} />;

  return (
    <div className="mx-auto max-w-xl p-4">
      <PageHeader
        title="Visitas de campo"
        subtitle={`Zona ${assignment.data.zoneId}. Ordenadas por prioridad de riesgo.`}
      />
      <div
        role="tablist"
        aria-label="Estado de las visitas"
        className="mb-3 grid grid-cols-2 rounded-md border border-slate-300 p-1"
      >
        {(['pending', 'done'] as const).map((t) => (
          <button
            key={t}
            role="tab"
            type="button"
            aria-selected={tab === t}
            onClick={() => setTab(t)}
            className={`min-h-10 rounded text-sm font-medium ${tab === t ? 'bg-[#123B5D] text-white' : 'text-slate-700'}`}
          >
            {t === 'pending' ? 'Pendientes' : 'Realizadas'}
          </button>
        ))}
      </div>
      {visits.isPending ? (
        <Loading />
      ) : visits.isError ? (
        <ErrorNotice error={visits.error} />
      ) : visits.data.length === 0 ? (
        <p className="py-6 text-center text-sm text-slate-500">
          {tab === 'pending' ? 'No tiene visitas pendientes en su zona.' : 'Aún no ha registrado visitas.'}
        </p>
      ) : (
        <ol
          className="flex flex-col gap-2"
          aria-label={tab === 'pending' ? 'Visitas pendientes por prioridad' : 'Visitas realizadas'}
        >
          {visits.data.map((v) => (
            <li key={v.id}>
              <Card className="flex items-center justify-between gap-3 p-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-sm font-semibold">{v.propertyId}</span>
                    <LevelBadge level={v.level} />
                  </div>
                  <p className="truncate text-sm text-slate-700">
                    {v.approxAddress} · {v.neighborhood}
                  </p>
                  <p className="text-xs text-slate-500">
                    {v.status === 'done' && v.visitedAt
                      ? `Visitada ${formatDateTime(v.visitedAt)}`
                      : v.reason}
                  </p>
                  {v.locationMismatch && (
                    <p className="text-xs font-medium text-amber-700">Ubicación lejos del inmueble</p>
                  )}
                </div>
                {v.status === 'pending' && (
                  <Button onClick={() => setSelected(v)} aria-label={`Registrar visita a ${v.propertyId}`}>
                    Registrar
                  </Button>
                )}
              </Card>
            </li>
          ))}
        </ol>
      )}
    </div>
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

  const pickPhotos = (list: FileList | null) => {
    const files = Array.from(list ?? []);
    const tooBig = files.find((f) => f.size > MAX_PHOTO_MB * 1024 * 1024);
    if (tooBig) return setPhotoError(`${tooBig.name} supera ${MAX_PHOTO_MB} MB.`);
    if (files.length > MAX_PHOTOS) return setPhotoError(`Máximo ${MAX_PHOTOS} fotos por visita.`);
    setPhotoError(undefined);
    setPhotos(files);
  };

  if (save.isSuccess) {
    const v = save.data.visit;
    return (
      <div className="mx-auto flex max-w-xl flex-col gap-3 p-4">
        <PageHeader title={`Visita registrada · ${v.propertyId}`} />
        <Notice tone={v.locationMismatch ? 'warning' : 'success'}>
          {v.locationMismatch
            ? `La ubicación quedó a ${v.distanceToPropertyM} m del inmueble. Planeación la revisará.`
            : `Ubicación verificada a ${v.distanceToPropertyM ?? '—'} m del inmueble.`}
        </Notice>
        {save.data.failedPhotos.length > 0 && (
          <Notice tone="warning">No se guardaron estas fotos: {save.data.failedPhotos.join('; ')}</Notice>
        )}
        <Card>
          <h2 className="mb-2 text-lg font-semibold text-slate-900">Autorización de mensajes preventivos</h2>
          <ConsentCapture propertyId={v.propertyId} visitId={v.id} />
        </Card>
        <Button variant="secondary" onClick={onClose}>
          Volver a la agenda
        </Button>
      </div>
    );
  }

  const blocked = save.error instanceof ApiError && save.error.status === 403;
  return (
    <div className="mx-auto max-w-xl p-4">
      <PageHeader
        title={`Visita a ${visit.propertyId}`}
        subtitle={`${visit.approxAddress ?? ''} · ${visit.neighborhood ?? ''} · ${visit.reason}`}
      />
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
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
        <Card>
          <h2 className="mb-2 text-sm font-semibold text-slate-900">1. Ubicación</h2>
          {geo.state.status === 'ready' ? (
            <Notice tone="success">
              Ubicación capturada (precisión ±{Math.round(geo.state.position.accuracyM)} m).
            </Notice>
          ) : geo.state.status === 'error' ? (
            <Notice tone="error">{geo.state.message}</Notice>
          ) : (
            <p className="text-sm text-slate-600">Capture la ubicación frente al inmueble. Es obligatoria.</p>
          )}
          <Button
            className="mt-2 w-full"
            variant="secondary"
            disabled={geo.state.status === 'locating'}
            onClick={geo.locate}
          >
            {geo.state.status === 'locating'
              ? 'Obteniendo ubicación…'
              : position
                ? 'Capturar de nuevo'
                : 'Capturar ubicación'}
          </Button>
        </Card>

        <Card className="flex flex-col gap-3">
          <h2 className="text-sm font-semibold text-slate-900">2. Observación</h2>
          <Field label="Estado estructural observado" htmlFor="visit-state">
            <select
              id="visit-state"
              className={inputClass}
              value={state}
              onChange={(e) => setState(e.target.value as StructuralState | '')}
            >
              <option value="">Sin registrar</option>
              {STATES.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
          </Field>
          <Field
            label="Notas"
            htmlFor="visit-notes"
            hint="Describa lo observado en la vivienda. No escriba nombres ni teléfonos."
          >
            <textarea
              id="visit-notes"
              className={`${inputClass} min-h-24`}
              maxLength={2000}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </Field>
        </Card>

        <Card className="flex flex-col gap-2">
          <h2 className="text-sm font-semibold text-slate-900">3. Fotos (opcional)</h2>
          <Field
            label={`Hasta ${MAX_PHOTOS} fotos de la vivienda`}
            htmlFor="visit-photos"
            hint="Se eliminan los metadatos (EXIF) antes de guardarlas. Evite fotografiar a personas."
          >
            <input
              id="visit-photos"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              capture="environment"
              multiple
              className="text-sm"
              onChange={(e) => pickPhotos(e.target.files)}
            />
          </Field>
          {photoError && <Notice tone="error">{photoError}</Notice>}
          {photos.length > 0 && (
            <p className="text-xs text-slate-600">{photos.length} foto(s) seleccionada(s).</p>
          )}
        </Card>

        {save.isError &&
          (blocked ? (
            <Notice tone="error">El inmueble no pertenece a su zona asignada.</Notice>
          ) : (
            <ErrorNotice error={save.error} />
          ))}
        <div className="flex gap-2">
          <Button variant="secondary" className="flex-1" onClick={onClose}>
            Cancelar
          </Button>
          <button
            type="submit"
            className="inline-flex min-h-10 flex-1 items-center justify-center rounded-md bg-[#123B5D] px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
            disabled={!position || save.isPending}
          >
            {save.isPending ? 'Guardando…' : 'Guardar visita'}
          </button>
        </div>
      </form>
    </div>
  );
}
