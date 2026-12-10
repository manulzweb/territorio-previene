import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useSearch } from '@tanstack/react-router';
import { useState } from 'react';
import { PageContainer } from '@/app/Shell';
import { formatInt } from '@/config/format';
import { api, unwrap } from '@/lib/api/client';
import type { Ingestion } from '@/lib/api/types';
import { Button } from '@/ui/Button';
import { CheckOutlined } from '@ant-design/icons';
import { Alert, Button as AntButton, Input } from 'antd';
import styles from '../Operations.module.css';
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
      <ol className={styles.steps}>
        {STEPS.map((step, index) => (
          <li key={step.key}>
            <AntButton
              block
              disabled={!reachable(step.key)}
              type={index === idx ? 'primary' : 'default'}
              onClick={() => onGo(step.key)}
              aria-current={index === idx ? 'step' : undefined}
              className={styles.step}
              icon={index < idx ? <CheckOutlined /> : undefined}
            >
              <span className={styles.stepCopy}>
                <strong>{step.title}</strong>
                <span className={styles.stepHint}>{step.hint}</span>
              </span>
            </AntButton>
          </li>
        ))}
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
      <label className={styles.field} htmlFor="ingestion-reject-reason">
        Motivo (queda en el historial y la auditoría)
        <Input.TextArea
          id="ingestion-reject-reason"
          rows={3}
          maxLength={2000}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
      </label>
      {reject.error && <Alert type="error" showIcon title={reject.error.message} />}
    </Dialog>
  );
}

function PublishedResult({ result, onNew }: { result: PublishedIngestion; onNew: () => void }) {
  const risk = result.risk;
  return (
    <div className={styles.stack}>
      <Alert
        type="success"
        showIcon
        title="Edición publicada"
        description={`${formatInt(result.report?.summary?.propertiesValid)} inmuebles válidos ya están disponibles para planificación, campo, familias y la consulta pública.`}
      />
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
        <p role="alert" className={styles.error}>
          {risk.message}
        </p>
      ) : null}
      <div className={styles.controlRow}>
        <Link to="/planner/territory" className={styles.downloadLink}>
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
      <div className={styles.stack}>
        <p>No se encontró la edición. Puede haber sido descartada.</p>
        <Button onClick={() => open()}>Cargar una edición nueva</Button>
      </div>
    );
  else if (current === 'risk' && inReview) body = <RiskStep ingestionId={ing.id} />;
  else if (current === 'publish' && inReview)
    body = (
      <div className={styles.stack}>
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
    <div className={styles.workflowFooter}>
      <Button variant="ghost" onClick={() => setDialog('reject')}>
        Rechazar edición
      </Button>
      <div className={styles.controlRow}>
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
        <div className={styles.stack}>
          {ing && !inReview && !published && (
            <Alert
              type="info"
              showIcon
              title="Esta edición ya no está en revisión"
              description="Puede consultarla, restaurarla o descartarla desde el historial."
            />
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
