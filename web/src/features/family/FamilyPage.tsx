import { PrinterOutlined } from '@ant-design/icons';
import { Alert, Button, Switch } from 'antd';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { RiskLandscape } from '@/brand/Illustrations';
import { PageContainer } from '@/app/Shell';
import { formatDateTime } from '@/config/format';
import { api, unwrap } from '@/lib/api/client';
import { queries } from '@/lib/api/queries';
import type { FamilyProfile, RiskLevel } from '@/lib/api/types';
import { HAZARD_LABEL, LEVEL_LABEL } from '@/lib/labels';
import { ProvenanceTag } from '@/ui/ProvenanceTag';
import { QueryBoundary } from '@/ui/states';
import styles from './FamilyPage.module.css';

const LEVEL_TEXT: Record<RiskLevel, string> = {
  low: 'Su vivienda tiene un riesgo bajo. Manténgase informado.',
  medium: 'Su vivienda tiene un riesgo medio. Prepárese y conozca su ruta de evacuación.',
  high: 'Su vivienda tiene un riesgo alto. Siga las recomendaciones y esté atento a las alertas.',
  critical: 'Su vivienda tiene un riesgo crítico. Atienda las indicaciones de las autoridades.',
};
type ConsentChannel = FamilyProfile['consents'][number]['channel'];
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
      unwrap(await api.POST('/family/consent', { body: b })),
    onSuccess: (data) => qc.setQueryData(queries.familyProfile().queryKey, data),
  });
  return (
    <PageContainer>
      <QueryBoundary query={q}>
        {(profile) => (
          <article aria-label="Ficha para la familia" className={styles.profile}>
            <header className={styles.header}>
              <div>
                <h1>Ficha para la familia</h1>
                <p>
                  {profile.neighborhood} · {profile.zoneName} · {HAZARD_LABEL[profile.hazardType]}
                </p>
              </div>
              <Button
                icon={<PrinterOutlined aria-hidden />}
                className="no-print"
                onClick={() => window.print()}
              >
                Imprimir ficha
              </Button>
            </header>
            <section aria-labelledby="family-risk" className={styles.risk} data-level={profile.level}>
              <RiskLandscape level={profile.level} className={styles.riskArt} />
              <h2 id="family-risk">
                Nivel de riesgo <strong>{LEVEL_LABEL[profile.level]}</strong>
              </h2>
              <p>{LEVEL_TEXT[profile.level]}</p>
            </section>
            <section aria-labelledby="what-to-do" className={styles.section}>
              <h2 id="what-to-do">Qué hacer</h2>
              <ol className={styles.checklist}>
                {profile.whatToDo.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ol>
            </section>
            <section aria-labelledby="notices" className={`${styles.section} no-print`}>
              <h2 id="notices">Avisos preventivos</h2>
              <p>
                Elija por dónde quiere recibir alertas por lluvia (SMS, WhatsApp o correo). Puede cambiarlo
                cuando quiera; sin su autorización no le enviamos mensajes.
              </p>
              <ul className={styles.channels}>
                {CHANNELS.map((channel) => {
                  const accepted =
                    profile.consents.find(({ channel: id }) => id === channel.id)?.accepted ?? false;
                  return (
                    <li key={channel.id}>
                      <span>{channel.label}</span>
                      <Switch
                        aria-label={`Aceptar mensajes de aviso por ${channel.label}`}
                        checked={accepted}
                        loading={consent.isPending && consent.variables.channel === channel.id}
                        disabled={consent.isPending}
                        onChange={(value) => consent.mutate({ channel: channel.id, accepted: value })}
                      />
                    </li>
                  );
                })}
              </ul>
              {consent.error && <Alert type="error" title={consent.error.message} showIcon />}
            </section>
            <footer className={styles.footer}>
              <ProvenanceTag provenance={profile.provenance} />
              {'updatedAt' in profile && (
                <span>Actualizado: {formatDateTime((profile as { updatedAt?: string }).updatedAt)}</span>
              )}
            </footer>
          </article>
        )}
      </QueryBoundary>
    </PageContainer>
  );
}
