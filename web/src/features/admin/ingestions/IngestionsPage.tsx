import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useSearch } from '@tanstack/react-router';
import { useState } from 'react';
import { PageContainer } from '@/app/Shell';
import { formatInt } from '@/config/format';
import { api, unwrap } from '@/lib/api/client';
import type { Ingestion } from '@/lib/api/types';
import { Button } from '@/ui/Button';
import { CheckOutlined } from '@ant-design/icons';
import { Alert, Input } from 'antd';
import { cx } from '@/ui/cx';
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
  { key: 'files', title: '1. Subir archivos', hint: 'Los 3 a la vez' },
  { key: 'review', title: '2. Revisar', hint: 'Qué se corrigió y cómo queda el riesgo' },
  { key: 'publish', title: '3. Publicar', hint: 'El equipo empieza a usarlos' },
] as const;
type StepKey = (typeof STEPS)[number]['key'];

function Stepper({ current }: { current: StepKey }) {
  const idx = STEPS.findIndex((s) => s.key === current);
  return (
    <nav aria-label="Pasos para cargar datos">
      <ol className={styles.steps}>
        {STEPS.map((step, index) => (
          <li
            key={step.key}
            aria-current={index === idx ? 'step' : undefined}
            className={cx(styles.step, index === idx && styles.stepCurrent, index < idx && styles.stepDone)}
          >
            {index < idx && <CheckOutlined aria-hidden />}
            <span className={styles.stepCopy}>
              <strong>{step.title}</strong>
              <span className={styles.stepHint}>{step.hint}</span>
            </span>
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
      title="Descartar estos datos"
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
            Descartar
          </Button>
        </>
      }
    >
      <label className={styles.field} htmlFor="ingestion-reject-reason">
        ¿Por qué no se publican? (queda anotado en el historial)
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
        title="Datos publicados"
        description={`${formatInt(result.report?.summary?.propertiesValid)} viviendas ya están disponibles para planeación, el equipo de campo, las familias y la consulta pública.`}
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
          Ver dónde está el riesgo
        </Link>
        <Button variant="ghost" onClick={onNew}>
          Cargar otros datos
        </Button>
      </div>
    </div>
  );
}

/** Admin data load (T03): upload the three files → review (quality + risk preview) → publish, plus history. */
export default function IngestionsPage() {
  const search = useSearch({ from: '/admin/ingestions' });
  const navigate = useNavigate();
  const id = search.id;
  const ingestion = useQuery({ ...ingestionQueries.ingestion(id ?? ''), enabled: Boolean(id) });
  const [dialog, setDialog] = useState<'publish' | 'reject' | null>(null);
  const [published, setPublished] = useState<PublishedIngestion | null>(null);

  const open = (next?: string) => {
    setPublished(null);
    setDialog(null);
    void navigate({ to: '/admin/ingestions', search: next ? { id: next } : {} });
  };
  const ing = id ? ingestion.data : undefined;
  const inReview = ing?.status === 'in_review';
  const current: StepKey = published ? 'publish' : !id ? 'files' : 'review';

  let body;
  if (published) body = <PublishedResult result={published} onNew={() => open()} />;
  else if (!id) body = <FilesStep onUploaded={(i) => open(i.id)} />;
  else if (ingestion.isPending) body = <LoadingState label="Cargando los datos…" />;
  else if (!ing)
    body = (
      <div className={styles.stack}>
        <p>No encontramos estos datos. Puede que alguien los haya descartado.</p>
        <Button onClick={() => open()}>Subir datos nuevos</Button>
      </div>
    );
  else
    body = (
      <div className={styles.stack}>
        <ValidationStep ingestion={ing} />
        {inReview && <RiskStep ingestionId={ing.id} />}
      </div>
    );

  const footer = ing && inReview && !published && (
    <div className={styles.workflowFooter}>
      <Button variant="ghost" onClick={() => setDialog('reject')}>
        No publicar
      </Button>
      <Button variant="primary" onClick={() => setDialog('publish')}>
        Publicar estos datos
      </Button>
    </div>
  );

  return (
    <PageContainer>
      <PageHeader
        title="Cargar datos nuevos"
        description="Suba los 3 archivos, revise el resumen y publíquelos. Si algo sale mal, puede volver a los datos anteriores desde el historial."
        actions={
          id && !published ? (
            <Button variant="ghost" onClick={() => open()}>
              Subir otros archivos
            </Button>
          ) : undefined
        }
      />
      <Stepper current={current} />
      <Panel
        title={STEPS.find((s) => s.key === current)?.title}
        actions={
          ing && inReview && !published ? (
            <Button variant="primary" onClick={() => setDialog('publish')}>
              Publicar estos datos
            </Button>
          ) : ing && !published ? (
            <StatusTag status={ing.status} />
          ) : undefined
        }
      >
        <div className={styles.stack}>
          {ing && !inReview && !published && (
            <Alert
              type="info"
              showIcon
              title="Estos datos ya no están pendientes de revisión"
              description="Puede consultarlos o volver a usarlos desde el historial."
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
