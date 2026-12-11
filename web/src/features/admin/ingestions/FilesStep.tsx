import { Alert, Tag } from 'antd';
import styles from '../Operations.module.css';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useId, useRef, useState, type DragEvent } from 'react';
import { formatInt } from '@/config/format';
import { uploadIngestion } from '@/lib/api/client';
import type { Ingestion } from '@/lib/api/types';
import { Button } from '@/ui/Button';
import { cx } from '@/ui/cx';
import { guessKind, precheckFile, type FileKind, type FilePrecheck } from './precheck';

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
        styles.uploadSlot,
        over && styles.uploadActive,
        check?.ok && styles.uploadValid,
        check && !check.ok && styles.uploadInvalid,
      )}
    >
      <div className={styles.rowHeader}>
        <div>
          <p className={styles.subheading}>{title}</p>
          <p className={styles.muted}>{expected}</p>
        </div>
        {check && <Tag color={check.ok ? 'success' : 'error'}>{check.ok ? 'Listo' : 'Con errores'}</Tag>}
      </div>
      <label htmlFor={inputId} className={styles.uploadPicker}>
        {slot && slot !== 'checking' ? (
          <span className={styles.numeric}>{slot.file.name}</span>
        ) : slot === 'checking' ? (
          'Revisando el archivo…'
        ) : (
          <>
            Arrastre el archivo aquí o <span className={styles.linkText}>búsquelo</span>
          </>
        )}
      </label>
      <input
        id={inputId}
        type="file"
        accept={accept}
        aria-label={`Archivo de ${title.toLowerCase()} (${expected})`}
        className={styles.fileInput}
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onFile(f);
          e.target.value = '';
        }}
      />
      {check && (
        <div className={styles.stack}>
          <p className={styles.muted}>
            <span className={styles.numeric}>{formatInt(check.rows)}</span> {unit}
            {check.kind !== 'zones' && (
              <>
                {' · '}
                <span className={styles.numeric}>{formatInt(check.distinct)}</span> registros distintos
              </>
            )}
            {check.kind === 'zones' && (
              <>
                {' · '}
                <span className={styles.numeric}>{formatInt(check.distinct)}</span> zonas
              </>
            )}
          </p>
          {errors.map((i) => (
            <Alert key={i.message} type="error" showIcon title={i.message} />
          ))}
          {warnings.length > 0 && (
            <details className={styles.warning}>
              <summary className={styles.summary}>
                {warnings.length} {warnings.length === 1 ? 'detalle para revisar' : 'detalles para revisar'}{' '}
                (no impiden cargar)
              </summary>
              <ul className={styles.warningList}>
                {warnings.map((w, n) => (
                  <li key={n}>
                    {w.row != null && <span className={styles.code}>fila {w.row} · </span>}
                    {w.recordId && <span className={styles.numeric}>{w.recordId} · </span>}
                    {w.message}
                  </li>
                ))}
              </ul>
              {check.duplicateIds.length > 0 && (
                <p className={styles.code}>{check.duplicateIds.join(', ')}</p>
              )}
            </details>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * Step 1: the admin picks (or drops) the three challenge files in one go; each is matched by name, checked in the
 * browser and, once the three pass, uploaded automatically to the server-side quality review.
 */
export function FilesStep({ onUploaded }: { onUploaded: (ingestion: Ingestion) => void }) {
  const qc = useQueryClient();
  const pickerId = useId();
  const [slots, setSlots] = useState<Partial<Record<FileKind, Slot | 'checking'>>>({});
  const [unknown, setUnknown] = useState<string[]>([]);
  const [over, setOver] = useState(false);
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
  const addFiles = (files: File[]) => {
    const missed: string[] = [];
    for (const file of files) {
      const kind = guessKind(file.name);
      if (kind) void setFile(kind, file);
      else missed.push(file.name);
    }
    setUnknown(missed);
  };
  const ready = SLOTS.map((s) => slots[s.kind]).filter((s): s is Slot => !!s && s !== 'checking');
  const allOk = ready.length === SLOTS.length && ready.every((s) => s.check.ok);
  const submit = () => {
    const get = (k: FileKind) => (slots[k] as Slot).file;
    upload.mutate({ properties: get('properties'), households: get('households'), zones: get('zones') });
  };
  // As soon as the three files pass the quick check, send them: no extra "upload" click.
  const sent = useRef<string | null>(null);
  useEffect(() => {
    if (!allOk) return;
    const key = ready.map((r) => `${r.file.name}:${r.file.size}:${r.file.lastModified}`).join('|');
    if (sent.current === key) return;
    sent.current = key;
    submit();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allOk, slots]);

  return (
    <div className={styles.stack}>
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e: DragEvent) => {
          e.preventDefault();
          setOver(false);
          addFiles(Array.from(e.dataTransfer.files));
        }}
        className={cx(styles.dropAll, over && styles.uploadActive)}
      >
        <p className={styles.subheading}>Elija los 3 archivos a la vez</p>
        <p className={styles.muted}>
          Inmuebles, hogares y zonas de amenaza. Reconocemos cada archivo por su nombre.
        </p>
        <label htmlFor={pickerId} className={styles.dropAllButton}>
          Elegir archivos
        </label>
        <input
          id={pickerId}
          type="file"
          multiple
          accept=".csv,.geojson,.json"
          aria-label="Elegir los tres archivos de datos"
          className={styles.fileInput}
          onChange={(e) => {
            addFiles(Array.from(e.target.files ?? []));
            e.target.value = '';
          }}
        />
        {unknown.length > 0 && (
          <Alert
            type="warning"
            showIcon
            title={`No reconocimos: ${unknown.join(', ')}`}
            description="Arrástrelo a la casilla que corresponda."
          />
        )}
      </div>
      <div className={styles.uploadGrid}>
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
      {upload.isPending ? (
        <p role="status" className={styles.muted}>
          Revisando y limpiando los datos en el servidor. Tarda unos segundos…
        </p>
      ) : upload.error ? (
        <div className={styles.actionBar}>
          <Alert type="error" showIcon title={upload.error.message} />
          <Button variant="primary" disabled={!allOk} onClick={submit}>
            Intentar de nuevo
          </Button>
        </div>
      ) : (
        <p className={styles.note}>
          Cuando estén los 3 archivos, la revisión empieza sola. Nada se borra ni se corrige sin quedar
          anotado.
        </p>
      )}
    </div>
  );
}
