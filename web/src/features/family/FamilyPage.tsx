import {
  AlertOutlined,
  EnvironmentOutlined,
  MedicineBoxOutlined,
  PhoneOutlined,
  PrinterOutlined,
  SafetyOutlined,
} from '@ant-design/icons';
import { Alert, Switch } from 'antd';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import type { ReactNode } from 'react';
import { RiskLandscape } from '@/brand/Illustrations';
import { formatDateTime } from '@/config/format';
import { api, unwrap } from '@/lib/api/client';
import { queries } from '@/lib/api/queries';
import { RISK_LEVELS, type FamilyProfile, type HazardType, type RiskLevel } from '@/lib/api/types';
import { LEVEL_LABEL } from '@/lib/labels';
import { CitizenError, CitizenLoading } from './CitizenState';
import PhoneSection from './PhoneSection';
import styles from './FamilyPage.module.css';

/** What the hazard means for a household, in everyday words. */
const HAZARD_PLAIN: Record<HazardType, string> = {
  flood: 'puede inundarse cuando llueve fuerte',
  landslide: 'el terreno puede deslizarse cuando llueve fuerte',
  wildfire: 'puede verse afectada por incendios en la vegetación cercana',
};

const LEVEL_MESSAGE: Record<RiskLevel, { title: string; text: string }> = {
  low: { title: 'Riesgo bajo', text: 'Por ahora no tiene que hacer nada especial. Manténgase informado.' },
  medium: {
    title: 'Riesgo medio',
    text: 'Prepárese: conozca su ruta de evacuación y tenga a mano lo básico.',
  },
  high: { title: 'Riesgo alto', text: 'Prepárese hoy y esté atento a las alertas de lluvia.' },
  critical: {
    title: 'Riesgo crítico',
    text: 'Su vivienda necesita atención. Siga estos pasos y las indicaciones de las autoridades.',
  },
};

/** Picks an icon for each recommendation, so the list can be scanned without reading every word. */
function stepIcon(text: string): ReactNode {
  const t = text.toLowerCase();
  if (t.includes('123')) return <PhoneOutlined />;
  if (t.includes('morral') || t.includes('medicamento')) return <MedicineBoxOutlined />;
  if (t.includes('ruta') || t.includes('punto de encuentro')) return <EnvironmentOutlined />;
  if (t.includes('aléjese') || t.includes('alejese')) return <AlertOutlined />;
  return <SafetyOutlined />;
}

type ConsentChannel = FamilyProfile['consents'][number]['channel'];
const CHANNELS: { id: ConsentChannel; label: string; name: string }[] = [
  { id: 'sms', label: 'Mensaje de texto', name: 'SMS' },
  { id: 'whatsapp', label: 'WhatsApp', name: 'WhatsApp' },
  { id: 'email', label: 'Correo electrónico', name: 'correo electrónico' },
];

/** The source data writes "Sin dato" when the neighborhood is unknown. */
const hasNeighborhood = (name: string | null | undefined): name is string =>
  Boolean(name && name.trim() && name.trim().toLowerCase() !== 'sin dato');

function LevelScale({ level }: { level: RiskLevel }) {
  return (
    <ol className={styles.scale} aria-label="Escala de riesgo, de bajo a crítico">
      {RISK_LEVELS.map((l) => (
        <li key={l} data-level={l} aria-current={l === level ? 'true' : undefined}>
          <span aria-hidden className={styles.scaleBar} />
          <span className={styles.scaleLabel}>{LEVEL_LABEL[l]}</span>
        </li>
      ))}
    </ol>
  );
}

export default function FamilyPage() {
  const [pushEnabled, setPushEnabled] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const enablePush = async () => {
    setPushBusy(true);
    try {
      const registration = await navigator.serviceWorker.ready;
      if (Notification.permission === 'default') await Notification.requestPermission();
      if (Notification.permission === 'denied') return;
      const subscription = await registration.pushManager.getSubscription();
      await fetch('/api/family/push/subscribe', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(subscription ? { subscription: subscription.toJSON() } : { simulated: true }),
      });
      setPushEnabled(true);
    } finally {
      setPushBusy(false);
    }
  };
  const qc = useQueryClient();
  const q = useQuery(queries.familyProfile());
  const consent = useMutation({
    mutationFn: async (b: { channel: ConsentChannel; accepted: boolean }): Promise<FamilyProfile> =>
      unwrap(await api.POST('/family/consent', { body: b })),
    onSuccess: (data) => qc.setQueryData(queries.familyProfile().queryKey, data),
  });
  if (q.isPending) return <CitizenLoading label="Cargando la información de su vivienda…" />;
  if (q.error || !q.data)
    return (
      <CitizenError
        error={q.error}
        onRetry={() => void q.refetch()}
        notFound={{
          title: 'Su información todavía no está lista',
          text: 'Estamos actualizando la información de su barrio. Vuelva a entrar más tarde.',
        }}
      />
    );
  const profile = q.data;
  const message = LEVEL_MESSAGE[profile.level];
  const urgent = profile.level === 'high' || profile.level === 'critical';
  const updatedAt = (profile as { updatedAt?: string }).updatedAt;
  return (
    <article aria-label="Su vivienda" className={styles.profile}>
      <header className={styles.intro}>
        <h1>Su vivienda</h1>
        <p>
          <EnvironmentOutlined aria-hidden />{' '}
          {hasNeighborhood(profile.neighborhood) ? `Barrio ${profile.neighborhood}` : profile.zoneName}
        </p>
      </header>

      <section aria-labelledby="family-risk" className={styles.status} data-level={profile.level}>
        <RiskLandscape level={profile.level} className={styles.statusArt} />
        <p className={styles.statusEyebrow}>Nivel de riesgo</p>
        <h2 id="family-risk" className={styles.statusTitle}>
          {message.title}
        </h2>
        <p className={styles.statusText}>
          Está en una zona que {HAZARD_PLAIN[profile.hazardType]}. {message.text}
        </p>
        <LevelScale level={profile.level} />
      </section>

      {urgent && (
        <a href="tel:123" className={`${styles.call} no-print`}>
          <PhoneOutlined aria-hidden /> Llamar a emergencias · 123
        </a>
      )}

      <section aria-labelledby="what-to-do" className={styles.card}>
        <h2 id="what-to-do">Qué hacer ahora</h2>
        <ol className={styles.steps}>
          {profile.whatToDo.map((item) => (
            <li key={item}>
              <span className={styles.stepIcon} aria-hidden>
                {stepIcon(item)}
              </span>
              <span>{item}</span>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="notices" className={`${styles.card} no-print`}>
        <h2 id="notices">¿Le avisamos cuando llueva fuerte?</h2>
        <p className={styles.muted}>
          Elija por dónde. Solo le escribimos si usted lo activa, y puede apagarlo cuando quiera.
        </p>
        <ul className={styles.channels}>
          {CHANNELS.map((channel) => {
            const accepted = profile.consents.find(({ channel: id }) => id === channel.id)?.accepted ?? false;
            return (
              <li key={channel.id}>
                <span>{channel.label}</span>
                <Switch
                  aria-label={`Aceptar mensajes de aviso por ${channel.name}`}
                  checked={accepted}
                  loading={consent.isPending && consent.variables.channel === channel.id}
                  disabled={consent.isPending}
                  onChange={(value) => consent.mutate({ channel: channel.id, accepted: value })}
                />
              </li>
            );
          })}
        </ul>
        <p role="status" className={styles.muted}>
          {consent.isSuccess && !consent.isPending
            ? consent.variables.accepted
              ? `Listo. Le avisaremos por ${CHANNELS.find((c) => c.id === consent.variables.channel)?.name ?? 'ese medio'}.`
              : `Listo. Ya no le escribiremos por ${CHANNELS.find((c) => c.id === consent.variables.channel)?.name ?? 'ese medio'}.`
            : ''}
        </p>
        {consent.error && (
          <Alert
            type="error"
            title="No pudimos guardar el cambio. Revise su conexión e intente de nuevo."
            showIcon
          />
        )}
      </section>
      <section aria-labelledby="push-notices" className={`${styles.card} no-print`}>
        <h2 id="push-notices">Avisarme en este celular</h2>
        <p className={styles.muted}>
          Reciba avisos preventivos en este navegador y puede apagarlos cuando quiera.
        </p>
        <Switch
          aria-label="Avisarme en este celular"
          checked={pushEnabled}
          loading={pushBusy}
          onChange={(value) => {
            if (value) void enablePush();
          }}
        />
      </section>

      <PhoneSection />

      <section aria-labelledby="contacts" className={styles.card}>
        <h2 id="contacts">Teléfonos útiles</h2>
        <ul className={styles.contacts}>
          <li>
            <span>Emergencias</span>
            <a href="tel:123">123</a>
          </li>
          <li>
            <span>Bomberos</span>
            <a href="tel:119">119</a>
          </li>
          <li>
            <span>Cruz Roja</span>
            <a href="tel:132">132</a>
          </li>
        </ul>
      </section>

      <div className={styles.actions}>
        <button type="button" className={`${styles.print} no-print`} onClick={() => window.print()}>
          <PrinterOutlined aria-hidden /> Imprimir esta página
        </button>
        {updatedAt && <p className={styles.muted}>Actualizada el {formatDateTime(updatedAt)}</p>}
      </div>
    </article>
  );
}
