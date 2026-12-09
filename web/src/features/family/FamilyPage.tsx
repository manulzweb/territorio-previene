import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { PageContainer } from '@/app/Shell';
import { formatDateTime } from '@/config/format';
import { api, unwrap } from '@/lib/api/client';
import { queries } from '@/lib/api/queries';
import type { FamilyProfile, NotificationChannel, RiskLevel } from '@/lib/api/types';
import { HAZARD_LABEL, LEVEL_LABEL } from '@/lib/labels';
import { Button } from '@/ui/Button';
import { cx } from '@/ui/cx';
import { ProvenanceTag } from '@/ui/ProvenanceTag';
import { QueryBoundary } from '@/ui/states';
import { Switch } from '@/ui/Switch';

const LEVEL_TEXT: Record<RiskLevel, string> = {
  low: 'Su vivienda tiene un riesgo bajo. Manténgase informado.',
  medium: 'Su vivienda tiene un riesgo medio. Prepárese y conozca su ruta de evacuación.',
  high: 'Su vivienda tiene un riesgo alto. Siga las recomendaciones y esté atento a las alertas.',
  critical: 'Su vivienda tiene un riesgo crítico. Atienda las indicaciones de las autoridades.',
};
const LEVEL_RING: Record<RiskLevel, string> = {
  low: 'border-risk-low/60 text-emerald-200',
  medium: 'border-risk-medium/60 text-yellow-100',
  high: 'border-risk-high/60 text-orange-200',
  critical: 'border-risk-critical/70 text-rose-200',
};
/** `email` is accepted by the message queue (migration 007); the consent endpoint is being extended to it. */
type ConsentChannel = NotificationChannel | 'email';
const CHANNELS: { id: ConsentChannel; label: string }[] = [
  { id: 'sms', label: 'SMS' },
  { id: 'whatsapp', label: 'WhatsApp' },
  { id: 'email', label: 'correo electrónico' },
];

export default function FamilyPage() {
  const qc = useQueryClient();
  const q = useQuery(queries.familyProfile());
  const consent = useMutation({
    mutationFn: async (b: { channel: ConsentChannel; accepted: boolean }): Promise<FamilyProfile> =>
      unwrap(
        await api.POST('/family/consent', { body: b as { channel: NotificationChannel; accepted: boolean } }),
      ),
    onSuccess: (data) => qc.setQueryData(queries.familyProfile().queryKey, data),
  });
  return (
    <PageContainer>
      <QueryBoundary query={q}>
        {(f) => (
          <article aria-label="Ficha para la familia" className="mx-auto max-w-2xl space-y-5">
            <header className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="eyebrow">Mi vivienda</p>
                <h1 className="text-xl font-semibold tracking-tight">Ficha para la familia</h1>
                <p className="text-sm text-ink-300">
                  {f.neighborhood} · {f.zoneName} · {HAZARD_LABEL[f.hazardType]}
                </p>
              </div>
              <Button size="sm" className="no-print" onClick={() => window.print()}>
                Imprimir ficha
              </Button>
            </header>
            <section
              aria-label="Nivel de riesgo"
              className={cx('panel flex items-center gap-5 border-2 p-5', LEVEL_RING[f.level])}
            >
              <div
                className={cx(
                  'grid size-20 shrink-0 place-items-center rounded-full border-2',
                  LEVEL_RING[f.level],
                )}
              >
                <span className="text-lg font-semibold">{LEVEL_LABEL[f.level]}</span>
              </div>
              <div>
                <p className="eyebrow">Nivel de riesgo</p>
                <p className="text-base text-ink-100">{LEVEL_TEXT[f.level]}</p>
              </div>
            </section>
            <section aria-labelledby="what-to-do" className="panel p-5">
              <h2 id="what-to-do" className="mb-3 text-base font-semibold">
                Qué hacer
              </h2>
              <ol className="space-y-2">
                {f.whatToDo.map((t, i) => (
                  <li key={t} className="flex gap-3 text-sm text-ink-200">
                    <span className="num grid size-6 shrink-0 place-items-center rounded-md border border-ink-600 font-mono text-xs text-ink-300">
                      {i + 1}
                    </span>
                    {t}
                  </li>
                ))}
              </ol>
            </section>
            <section aria-labelledby="notices" className="panel no-print p-5">
              <h2 id="notices" className="mb-1 text-base font-semibold">
                Avisos preventivos
              </h2>
              <p className="mb-3 text-sm text-ink-300">
                Elija por dónde quiere recibir alertas por lluvia (SMS, WhatsApp o correo). Puede cambiarlo
                cuando quiera; sin su autorización no le enviamos mensajes.
              </p>
              <ul className="space-y-2">
                {CHANNELS.map((c) => {
                  const accepted =
                    f.consents.find((x) => (x.channel as ConsentChannel) === c.id)?.accepted ?? false;
                  return (
                    <li
                      key={c.id}
                      className="flex items-center justify-between rounded-lg border border-ink-700 px-3 py-2"
                    >
                      <span className="text-sm first-letter:uppercase">{c.label}</span>
                      <Switch
                        label={`Aceptar mensajes de aviso por ${c.label}`}
                        checked={accepted}
                        disabled={consent.isPending}
                        onChange={(v) => consent.mutate({ channel: c.id, accepted: v })}
                      />
                    </li>
                  );
                })}
              </ul>
              {consent.error && (
                <p role="alert" className="mt-2 text-xs text-rose-300">
                  {consent.error.message}
                </p>
              )}
            </section>
            <footer className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-400">
              <ProvenanceTag provenance={f.provenance} />
              {'updatedAt' in f && (
                <span>Actualizado: {formatDateTime((f as { updatedAt?: string }).updatedAt)}</span>
              )}
            </footer>
          </article>
        )}
      </QueryBoundary>
    </PageContainer>
  );
}
