import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useSearch } from '@tanstack/react-router';
import { useState } from 'react';
import { PageContainer } from '@/app/Shell';
import { formatInt } from '@/config/format';
import { api, unwrap } from '@/lib/api/client';
import type { Ingestion } from '@/lib/api/types';
import { Button } from '@/ui/Button';
import { cx } from '@/ui/cx';
import { Dialog } from '@/ui/Dialog';
import { LevelDistribution } from '@/ui/LevelDistribution';
import { PageHeader } from '@/ui/PageHeader';
import { Panel } from '@/ui/Panel';
import { LoadingState } from '@/ui/states';
import { ingestionQueries } from './api';
import { FilesStep } from './FilesStep';
import { HistoryPanel, StatusTag } from './HistoryPanel';
import { PublishDialog, type PublishedIngestion } from './PublishDialog';
import { RiskStep } from './RiskStep';
import { ValidationStep } from './ValidationStep';

const STEPS = [
  { key: 'files', title: 'Archivos', hint: 'Subir y revisar' },
  { key: 'validation', title: 'Validación', hint: 'Pipeline de calidad' },
  { key: 'risk', title: 'Riesgo', hint: 'Vista previa OFICIAL-1' },
  { key: 'publish', title: 'Publicación', hint: 'Confirmar' },
] as const;
type StepKey = (typeof STEPS)[number]['key'];

function Stepper({
  current,
  reachable,
  onGo,
}: {
  current: StepKey;
  reachable: (k: StepKey) => boolean;
  onGo: (k: StepKey) => void;
}) {
  const idx = STEPS.findIndex((s) => s.key === current);
  return (
    <nav aria-label="Pasos de la carga de datos">
      <ol className="grid grid-cols-2 gap-2 md:grid-cols-4">
        {STEPS.map((s, i) => {
          const state = i < idx ? 'done' : i === idx ? 'current' : 'todo';
          return (
            <li key={s.key}>
              <button
                type="button"
                disabled={!reachable(s.key)}
                onClick={() => onGo(s.key)}
                aria-current={state === 'current' ? 'step' : undefined}
                className={cx(
                  'flex w-full items-center gap-3 rounded-lg border px-3 py-2 text-left transition-colors disabled:cursor-not-allowed',
                  state === 'current' && 'border-accent-400/60 bg-accent-400/10',
                  state === 'done' && 'border-emerald-400/30 bg-emerald-500/5 hover:border-emerald-400/60',
                  state === 'todo' && 'border-ink-700 bg-ink-850/40 opacity-70',
                )}
              >
                <span
                  className={cx(
                    'grid size-6 shrink-0 place-items-center rounded-full border font-mono text-[11px]',
                    state === 'done'
                      ? 'border-emerald-400/60 text-emerald-200'
                      : 'border-ink-500 text-ink-300',
                    state === 'current' && 'border-accent-400 text-accent-200',
                  )}
                  aria-hidden
                >
                  {state === 'done' ? '✓' : i + 1}
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-medium text-ink-100">{s.title}</span>
                  <span className="block truncate text-[11px] text-ink-400">{s.hint}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

function RejectDialog({
  ingestion,
  open,
  onClose,
  onDone,
}: {
  ingestion: Ingestion;
  open: boolean;
  onClose: () => void;
  onDone: () => void;
}) {
  const qc = useQueryClient();
  const [reason, setReason] = useState('');
  const reject = useMutation({
    mutationFn: async () =>
      unwrap(
        await api.POST('/ingestions/{ingestionId}/reject', {
          params: { path: { ingestionId: ingestion.id } },
          body: { reason: reason.trim() },
        }),
      ),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['ingestions'] });
      await qc.invalidateQueries({ queryKey: ['admin'] });
      onDone();
    },
  });
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Rechazar edición"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            variant="danger"
            disabled={!reason.trim()}
            loading={reject.isPending}
            onClick={() => reject.mutate()}
          >
            Rechazar
          </Button>
        </>
      }
    >
      <label className="block text-xs">
        Motivo (queda en el historial y la auditoría)
        <textarea
          className="field mt-1"
          rows={3}
          maxLength={2000}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
      </label>
      {reject.error && (
        <p role="alert" className="mt-2 text-xs text-rose-300">
          {reject.error.message}
        </p>
      )}
    </Dialog>
  );
}

function PublishedResult({ result, onNew }: { result: PublishedIngestion; onNew: () => void }) {
  const risk = result.risk;
  return (
    <div className="space-y-4">
      <div role="status" className="rounded-lg border border-emerald-400/40 bg-emerald-500/10 p-4">
        <p className="font-medium text-emerald-100">Edición publicada</p>
        <p className="mt-1 text-sm text-ink-200">
          {formatInt(result.report?.summary?.propertiesValid)} inmuebles válidos ya están disponibles para
          planificación, campo, familias y la consulta pública.
        </p>
      </div>
      {risk?.status === 'computed' && risk.summary ? (
        <LevelDistribution
          counts={{
            low: risk.summary.propertiesByLevel.low ?? 0,
            medium: risk.summary.propertiesByLevel.medium ?? 0,
            high: risk.summary.propertiesByLevel.high ?? 0,
            critical: risk.summary.propertiesByLevel.critical ?? 0,
          }}
        />
      ) : risk?.status === 'failed' ? (
        <p role="alert" className="text-sm text-rose-300">
          {risk.message}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Link
          to="/planner/territory"
          className="inline-flex h-10 items-center rounded-lg bg-accent-400 px-4 text-sm font-medium text-ink-950 hover:bg-accent-300"
        >
          Ver el territorio
        </Link>
        <Button onClick={onNew}>Cargar otra edición</Button>
      </div>
    </div>
  );
}

/** Admin data load (T03): upload → validation → risk preview → publish, plus edition history with rollback. */
export default function IngestionsPage() {
  const search = useSearch({ from: '/admin/ingestions' });
  const navigate = useNavigate();
  const id = search.id;
  const ingestion = useQuery({ ...ingestionQueries.ingestion(id ?? ''), enabled: Boolean(id) });
  const [step, setStep] = useState<StepKey>(id ? 'validation' : 'files');
  const [dialog, setDialog] = useState<'publish' | 'reject' | null>(null);
  const [published, setPublished] = useState<PublishedIngestion | null>(null);

  const open = (next?: string) => {
    setPublished(null);
    setDialog(null);
    setStep(next ? 'validation' : 'files');
    void navigate({ to: '/admin/ingestions', search: next ? { id: next } : {} });
  };
  const ing = id ? ingestion.data : undefined;
  const inReview = ing?.status === 'in_review';
  const current: StepKey = published ? 'publish' : !id ? 'files' : step;
  const reachable = (k: StepKey) => (k === 'files' ? !published : !!ing && (inReview || k === 'validation'));

  let body;
  if (published) body = <PublishedResult result={published} onNew={() => open()} />;
  else if (!id) body = <FilesStep onUploaded={(i) => open(i.id)} />;
  else if (ingestion.isPending) body = <LoadingState label="Cargando la edición…" />;
  else if (!ing)
    body = (
      <div className="space-y-3 text-sm text-ink-300">
        <p>No se encontró la edición. Puede haber sido descartada.</p>
        <Button onClick={() => open()}>Cargar una edición nueva</Button>
      </div>
    );
  else if (current === 'risk' && inReview) body = <RiskStep ingestionId={ing.id} />;
  else if (current === 'publish' && inReview)
    body = (
      <div className="space-y-3 text-sm text-ink-200">
        <p>
          Todo listo. Al publicar, esta edición reemplaza a la vigente para todos los roles y el motor guarda
          su riesgo OFICIAL-1.
        </p>
        <Button variant="primary" onClick={() => setDialog('publish')}>
          Publicar edición…
        </Button>
      </div>
    );
  else body = <ValidationStep ingestion={ing} />;

  const footer = ing && inReview && !published && (
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-ink-700 pt-4">
      <Button variant="ghost" onClick={() => setDialog('reject')}>
        Rechazar edición
      </Button>
      <div className="flex gap-2">
        {current !== 'validation' && (
          <Button onClick={() => setStep(current === 'publish' ? 'risk' : 'validation')}>Atrás</Button>
        )}
        {current === 'validation' && (
          <Button variant="primary" onClick={() => setStep('risk')}>
            Continuar: calcular riesgo
          </Button>
        )}
        {current === 'risk' && (
          <Button variant="primary" onClick={() => setStep('publish')}>
            Continuar a publicar
          </Button>
        )}
        {current === 'publish' && (
          <Button variant="primary" onClick={() => setDialog('publish')}>
            Publicar edición…
          </Button>
        )}
      </div>
    </div>
  );

  return (
    <PageContainer>
      <PageHeader
        eyebrow="Administración"
        title="Carga de datos"
        description="Suba los archivos del reto, revise la validación del pipeline y la vista previa del riesgo, y publique la edición con confirmación. Puede volver a cualquier edición anterior sin borrar datos."
        actions={
          id && !published ? (
            <Button variant="ghost" onClick={() => open()}>
              Nueva carga
            </Button>
          ) : undefined
        }
      />
      <Stepper current={current} reachable={reachable} onGo={(k) => (k === 'files' ? open() : setStep(k))} />
      <Panel
        title={STEPS.find((s) => s.key === current)?.title}
        eyebrow={ing ? `Edición ${ing.id.slice(0, 8)}` : 'Nueva edición'}
        actions={ing && !published ? <StatusTag status={ing.status} /> : undefined}
      >
        <div className="space-y-4">
          {ing && !inReview && !published && (
            <p className="rounded-lg border border-ink-600 bg-ink-850 p-3 text-xs text-ink-300">
              Esta edición ya no está en revisión: solo puede consultarse. Use el historial para restaurarla o
              descartarla.
            </p>
          )}
          {body}
          {footer}
        </div>
      </Panel>
      <HistoryPanel onOpen={(x) => open(x)} activeId={id} />
      {ing && inReview && (
        <>
          <PublishDialog
            ingestion={ing}
            open={dialog === 'publish'}
            onClose={() => setDialog(null)}
            onPublished={(r) => {
              setDialog(null);
              setPublished(r);
            }}
          />
          <RejectDialog
            ingestion={ing}
            open={dialog === 'reject'}
            onClose={() => setDialog(null)}
            onDone={() => {
              setDialog(null);
              open();
            }}
          />
        </>
      )}
    </PageContainer>
  );
}
