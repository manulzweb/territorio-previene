import { useMutation, useQuery } from '@tanstack/react-query';
import { Alert, Button, Input } from 'antd';
import { useState } from 'react';
import { env } from '@/config/env';
import { ApiError } from '@/lib/api/client';
import { PlanningSection } from './PlanningSection';
import styles from './Planning.module.css';

interface AiAnswer {
  text: string;
  model: string;
  toolsUsed: string[];
}

/** Endpoints del asistente local QVAC (no están en el contrato tipado v1.0.0: ver docs/qvac.md). */
async function aiFetch<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${env.VITE_API_BASE_URL}/ai${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    credentials: 'include',
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  if (!res.ok) {
    let message = 'El asistente local no respondió.';
    let code: string | undefined;
    try {
      const j = (await res.json()) as { code?: string; message?: string };
      code = j.code;
      if (j.message) message = j.message;
    } catch {
      /* sin cuerpo JSON */
    }
    throw new ApiError(res.status, message, code);
  }
  return (await res.json()) as T;
}

function useAiStatus() {
  return useQuery({
    queryKey: ['ai', 'status'],
    staleTime: 60_000,
    retry: false,
    queryFn: () => aiFetch<{ configured: boolean; model: string | null }>('/status'),
  });
}

function Answer({ answer }: { answer: AiAnswer }) {
  return (
    <div className={styles.stack} aria-live="polite">
      <p style={{ whiteSpace: 'pre-wrap', margin: 0 }}>{answer.text}</p>
      <p className={styles.metadata}>
        Generado con IA local (QVAC · {answer.model}). Borrador para revisión humana
        {answer.toolsUsed.length > 0 && ` · consultó: ${[...new Set(answer.toolsUsed)].join(', ')}`}.
      </p>
    </div>
  );
}

const errorText = (e: unknown) => (e instanceof Error ? e.message : 'No se pudo consultar al asistente.');

/** Explicación y borrador de aviso de una zona, generados por el modelo local con cifras agregadas del plan. */
export function ZoneAiBrief({ zoneId }: { zoneId: string }) {
  const status = useAiStatus();
  const brief = useMutation({
    mutationFn: (kind: 'explain' | 'notice') =>
      aiFetch<AiAnswer>(`/zones/${encodeURIComponent(zoneId)}/brief`, { kind }),
  });
  if (status.data && !status.data.configured) return null;
  return (
    <PlanningSection title="PrevIA powered by QVAC · asistente de IA local">
      <div className={styles.stack}>
        <p className={styles.muted}>
          El modelo corre en infraestructura propia y solo recibe cifras agregadas de la zona, sin datos
          personales.
        </p>
        <div className={styles.line}>
          <Button
            loading={brief.isPending && brief.variables === 'explain'}
            disabled={brief.isPending}
            onClick={() => brief.mutate('explain')}
          >
            Explicar la prioridad
          </Button>
          <Button
            loading={brief.isPending && brief.variables === 'notice'}
            disabled={brief.isPending}
            onClick={() => brief.mutate('notice')}
          >
            Borrador de aviso a familias
          </Button>
        </div>
        {brief.isError && <Alert type="warning" showIcon title={errorText(brief.error)} />}
        {brief.data && <Answer answer={brief.data} />}
      </div>
    </PlanningSection>
  );
}

/** Pregunta libre sobre el plan: el modelo llama herramientas de solo lectura (tool calling). */
export function PlanAiAsk() {
  const status = useAiStatus();
  const [question, setQuestion] = useState('');
  const ask = useMutation({ mutationFn: (q: string) => aiFetch<AiAnswer>('/ask', { question: q }) });
  if (status.data && !status.data.configured) return null;
  const submit = () => question.trim().length >= 3 && ask.mutate(question.trim());
  return (
    <PlanningSection title="Pregúntale al plan · PrevIA powered by QVAC">
      <div className={styles.stack}>
        <Input.Search
          value={question}
          maxLength={500}
          onChange={(e) => setQuestion(e.target.value)}
          onSearch={submit}
          enterButton="Preguntar"
          loading={ask.isPending}
          aria-label="Pregunta sobre el plan de prevención"
          placeholder="¿Qué zona atiendo primero y por qué?"
        />
        {ask.isError && <Alert type="warning" showIcon title={errorText(ask.error)} />}
        {ask.data && <Answer answer={ask.data} />}
      </div>
    </PlanningSection>
  );
}

/** Borrador de aviso para el diálogo de envío: solo referencia, el mensaje real sale con plantillas aprobadas. */
export function NoticeDraft({ zoneId }: { zoneId: string | undefined }) {
  const status = useAiStatus();
  const brief = useMutation({
    mutationFn: (id: string) =>
      aiFetch<AiAnswer>(`/zones/${encodeURIComponent(id)}/brief`, { kind: 'notice' }),
  });
  if (!status.data?.configured) return null;
  return (
    <div className={styles.stack}>
      <Button disabled={!zoneId} loading={brief.isPending} onClick={() => zoneId && brief.mutate(zoneId)}>
        Redactar texto sugerido con IA (QVAC)
      </Button>
      {brief.isError && <Alert type="warning" showIcon title={errorText(brief.error)} />}
      {brief.data && (
        <>
          <Answer answer={brief.data} />
          <p className={styles.metadata}>
            Es una sugerencia para revisar: los mensajes se envían con las plantillas aprobadas de cada canal.
          </p>
        </>
      )}
    </div>
  );
}
