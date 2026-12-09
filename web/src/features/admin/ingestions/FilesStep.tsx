import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useId, useState, type DragEvent } from 'react';
import { formatInt } from '@/config/format';
import { uploadIngestion } from '@/lib/api/client';
import type { Ingestion } from '@/lib/api/types';
import { Button } from '@/ui/Button';
import { cx } from '@/ui/cx';
import { precheckFile, type FileKind, type FilePrecheck } from './precheck';

const SLOTS: { kind: FileKind; title: string; expected: string; accept: string; unit: string }[] = [
  { kind: 'properties', title: 'Inmuebles', expected: 'inmuebles.csv', accept: '.csv', unit: 'filas' },
  { kind: 'households', title: 'Hogares', expected: 'hogares.csv', accept: '.csv', unit: 'filas' },
  {
    kind: 'zones',
    title: 'Zonas de amenaza',
    expected: 'zonas_amenaza.geojson',
    accept: '.geojson,.json',
    unit: 'elementos',
  },
];

interface Slot {
  file: File;
  check: FilePrecheck;
}

function FileSlot({
  title,
  expected,
  accept,
  unit,
  slot,
  onFile,
}: {
  title: string;
  expected: string;
  accept: string;
  unit: string;
  slot?: Slot | 'checking';
  onFile: (f: File) => void;
}) {
  const inputId = useId();
  const [over, setOver] = useState(false);
  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    const f = e.dataTransfer.files[0];
    if (f) onFile(f);
  };
  const check = slot && slot !== 'checking' ? slot.check : undefined;
  const errors = check?.issues.filter((i) => i.severity === 'error') ?? [];
  const warnings = check?.issues.filter((i) => i.severity === 'warning') ?? [];
  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={onDrop}
      className={cx(
        'flex flex-col rounded-xl border border-dashed p-4 transition-colors',
        over ? 'border-accent-400 bg-accent-400/5' : 'border-ink-600 bg-ink-850/50',
        check && !check.ok && 'border-solid border-rose-400/60',
        check?.ok && 'border-solid border-emerald-400/40',
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-sm font-medium text-ink-100">{title}</p>
          <p className="font-mono text-[11px] text-ink-400">{expected}</p>
        </div>
        {check && (
          <span
            className={cx(
              'rounded border px-1.5 py-0.5 text-[11px]',
              check.ok ? 'border-emerald-400/50 text-emerald-200' : 'border-rose-400/50 text-rose-200',
            )}
          >
            {check.ok ? 'Listo' : 'Con errores'}
          </span>
        )}
      </div>
      <label
        htmlFor={inputId}
        className="mt-3 cursor-pointer rounded-lg border border-ink-700 bg-ink-900/60 px-3 py-4 text-center text-xs text-ink-300 hover:border-ink-500"
      >
        {slot && slot !== 'checking' ? (
          <span className="font-mono text-ink-100">{slot.file.name}</span>
        ) : slot === 'checking' ? (
          'Revisando el archivo…'
        ) : (
          <>
            Arrastre el archivo aquí o <span className="text-accent-300">selecciónelo</span>
          </>
        )}
      </label>
      <input
        id={inputId}
        type="file"
        accept={accept}
        aria-label={`Archivo de ${title.toLowerCase()} (${expected})`}
        className="sr-only"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onFile(f);
          e.target.value = '';
        }}
      />
      {check && (
        <div className="mt-3 space-y-2 text-xs">
          <p className="text-ink-300">
            <span className="num font-mono text-ink-100">{formatInt(check.rows)}</span> {unit}
            {check.kind !== 'zones' && (
              <>
                {' · '}
                <span className="num font-mono text-ink-100">{formatInt(check.distinct)}</span>{' '}
                identificadores únicos
              </>
            )}
            {check.kind === 'zones' && (
              <>
                {' · '}
                <span className="num font-mono text-ink-100">{formatInt(check.distinct)}</span> zonas
              </>
            )}
          </p>
          {errors.map((i) => (
            <p key={i.message} role="alert" className="text-rose-300">
              {i.message}
            </p>
          ))}
          {warnings.length > 0 && (
            <details className="text-amber-200">
              <summary className="cursor-pointer">
                {warnings.length} {warnings.length === 1 ? 'advertencia' : 'advertencias'}
              </summary>
              <ul className="mt-1 max-h-40 space-y-0.5 overflow-y-auto text-ink-300">
                {warnings.map((w, n) => (
                  <li key={n}>
                    {w.row != null && <span className="font-mono text-ink-400">fila {w.row} · </span>}
                    {w.recordId && <span className="font-mono">{w.recordId} · </span>}
                    {w.message}
                  </li>
                ))}
              </ul>
              {check.duplicateIds.length > 0 && (
                <p className="mt-1 font-mono text-[11px] text-ink-300">{check.duplicateIds.join(', ')}</p>
              )}
            </details>
          )}
        </div>
      )}
    </div>
  );
}

/** Step 1: choose the three challenge files, pre-check them in the browser and upload them to the pipeline. */
export function FilesStep({ onUploaded }: { onUploaded: (ingestion: Ingestion) => void }) {
  const qc = useQueryClient();
  const [slots, setSlots] = useState<Partial<Record<FileKind, Slot | 'checking'>>>({});
  const upload = useMutation({
    mutationFn: uploadIngestion,
    onSuccess: async (ing) => {
      await qc.invalidateQueries({ queryKey: ['ingestions'] });
      await qc.invalidateQueries({ queryKey: ['admin'] });
      onUploaded(ing);
    },
  });
  const setFile = async (kind: FileKind, file: File) => {
    setSlots((s) => ({ ...s, [kind]: 'checking' }));
    const check = await precheckFile(kind, file);
    setSlots((s) => ({ ...s, [kind]: { file, check } }));
  };
  const ready = SLOTS.map((s) => slots[s.kind]).filter((s): s is Slot => !!s && s !== 'checking');
  const allOk = ready.length === SLOTS.length && ready.every((s) => s.check.ok);
  const submit = () => {
    const get = (k: FileKind) => (slots[k] as Slot).file;
    upload.mutate({ properties: get('properties'), households: get('households'), zones: get('zones') });
  };
  return (
    <div className="space-y-4">
      <div className="grid gap-3 md:grid-cols-3">
        {SLOTS.map((s) => (
          <FileSlot
            key={s.kind}
            title={s.title}
            expected={s.expected}
            accept={s.accept}
            unit={s.unit}
            slot={slots[s.kind]}
            onFile={(f) => void setFile(s.kind, f)}
          />
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-xs text-ink-400">
          Esta revisión rápida solo comprueba columnas, filas y duplicados en su navegador. La limpieza
          oficial la hace el Data Quality Pipeline en el servidor; nada se descarta ni se corrige en silencio.
        </p>
        <Button variant="primary" disabled={!allOk} loading={upload.isPending} onClick={submit}>
          Cargar y validar
        </Button>
      </div>
      {upload.isPending && (
        <p role="status" className="text-xs text-ink-300">
          El pipeline de calidad está limpiando los datos. Puede tardar unos segundos…
        </p>
      )}
      {upload.error && (
        <p role="alert" className="text-sm text-rose-300">
          {upload.error.message}
        </p>
      )}
    </div>
  );
}
