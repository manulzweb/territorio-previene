import { BellOutlined, MobileOutlined } from '@ant-design/icons';
import { Alert, Button, Switch } from 'antd';
import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { api, unwrap } from '@/lib/api/client';
import {
  notificationPermission,
  PushPermissionDenied,
  pushSupport,
  subscribeThisDevice,
  unsubscribeThisDevice,
} from '@/lib/push/browser';
import styles from '../FamilyPage.module.css';
import pushStyles from './PushSection.module.css';

const familyPushQuery = () =>
  queryOptions({
    queryKey: ['family', 'push'],
    staleTime: 0,
    queryFn: async ({ signal }) => unwrap(await api.GET('/family/push/status', { signal })),
  });

interface TestResult {
  simulated: boolean;
  notification: { title: string; body: string };
}

/**
 * "Avisarme en este celular": free browser notifications (Web Push). Permission is requested only after the person
 * flips the switch. In simulation (server without VAPID keys) a demo device is registered instead and the test button
 * shows on screen what the alert would look like.
 */
export function PushSection() {
  const qc = useQueryClient();
  const status = useQuery(familyPushQuery());
  const [message, setMessage] = useState('');
  const [denied, setDenied] = useState(notificationPermission() === 'denied');
  const [test, setTest] = useState<TestResult | null>(null);
  const refresh = () => qc.invalidateQueries({ queryKey: ['family'] });

  const turnOn = useMutation({
    mutationFn: async (publicKey: string | null) => {
      if (publicKey === null)
        return unwrap(await api.POST('/family/push/subscribe', { body: { simulated: true } }));
      const subscription = await subscribeThisDevice(publicKey);
      return unwrap(
        await api.POST('/family/push/subscribe', {
          body: {
            subscription: subscription as { endpoint: string; keys: { p256dh: string; auth: string } },
          },
        }),
      );
    },
    onSuccess: () => {
      setDenied(false);
      setTest(null);
      setMessage('Listo. Le avisaremos en este celular cuando haya una alerta para su zona.');
      void refresh();
    },
    onError: (error) => {
      if (error instanceof PushPermissionDenied) setDenied(true);
      setMessage('');
    },
  });

  const turnOff = useMutation({
    mutationFn: async () => {
      const endpoint = await unsubscribeThisDevice();
      return unwrap(await api.POST('/family/push/unsubscribe', { body: endpoint ? { endpoint } : {} }));
    },
    onSuccess: () => {
      setTest(null);
      setMessage('Listo. Ya no le enviaremos avisos a este celular.');
      void refresh();
    },
  });

  const sendTest = useMutation({
    mutationFn: async () => unwrap(await api.POST('/family/push/test')) as TestResult,
    onSuccess: (result) => {
      setTest(result);
      setMessage(
        result.simulated
          ? 'Modo de demostración: así se vería el aviso en su celular.'
          : 'Le enviamos un aviso de prueba. Debería aparecer en unos segundos.',
      );
    },
  });

  if (status.isPending) return null;
  if (status.error || !status.data) return null; // The rest of the page works without this block.

  const { mode, publicKey, enabled } = status.data;
  const support = mode === 'live' ? pushSupport() : 'ready';
  const busy = turnOn.isPending || turnOff.isPending;
  const failed = turnOn.error && !(turnOn.error instanceof PushPermissionDenied);

  return (
    <section aria-labelledby="push-notices" className={`${styles.card} no-print`}>
      <h2 id="push-notices">Avisarme en este celular</h2>
      <p className={styles.muted}>
        Reciba las alertas de lluvia como una notificación en este celular. No cuesta nada y no tiene que
        darnos su número. Puede apagarlas cuando quiera.
      </p>

      {support === 'needs-install' && (
        <div className={pushStyles.install} role="note">
          <MobileOutlined aria-hidden />
          <div>
            <strong>En iPhone, primero agregue PrevIA a su pantalla de inicio</strong>
            <ol>
              <li>Abra esta página en Safari y toque el botón Compartir.</li>
              <li>Elija «Agregar a pantalla de inicio».</li>
              <li>Abra PrevIA desde ese ícono y active los avisos aquí.</li>
            </ol>
            <span className={styles.muted}>
              Necesita iOS 16.4 o más reciente. Apple no permite avisos desde Safari.
            </span>
          </div>
        </div>
      )}
      {support === 'unsupported' && (
        <Alert
          type="info"
          showIcon
          title="Este navegador no permite recibir avisos. Pruebe con Chrome, Edge o Firefox, o use otro medio de la lista de arriba."
        />
      )}

      {support === 'ready' && (
        <>
          <div className={pushStyles.row}>
            <span id="push-switch-label">
              <BellOutlined aria-hidden /> Avisos en este celular
            </span>
            <Switch
              aria-labelledby="push-switch-label"
              checked={enabled}
              loading={busy}
              disabled={busy || (mode === 'live' && !publicKey)}
              onChange={(value) => {
                setMessage('');
                if (value) turnOn.mutate(mode === 'live' ? publicKey : null);
                else turnOff.mutate();
              }}
            />
          </div>
          <p className={styles.muted}>
            Al activarlos, usted autoriza que PrevIA le envíe avisos preventivos a este celular (Ley 1581 de
            2012). Apagar el interruptor retira esa autorización.
          </p>
          {mode === 'simulation' && (
            <p className={styles.muted}>Modo de demostración: no se envían notificaciones reales.</p>
          )}
          {enabled && (
            <Button
              onClick={() => sendTest.mutate()}
              loading={sendTest.isPending}
              icon={<BellOutlined aria-hidden />}
            >
              Enviar aviso de prueba
            </Button>
          )}
        </>
      )}

      {denied && mode === 'live' && (
        <Alert
          type="warning"
          showIcon
          title="Este celular tiene bloqueados los avisos de PrevIA. Actívelos en los ajustes del navegador (el candado junto a la dirección) y vuelva a intentarlo."
        />
      )}
      {failed && (
        <Alert
          type="error"
          showIcon
          title="No pudimos activar los avisos. Revise su conexión e intente de nuevo."
        />
      )}
      {(turnOff.error || sendTest.error) && (
        <Alert
          type="error"
          showIcon
          title={
            sendTest.error instanceof Error && sendTest.error.message
              ? sendTest.error.message
              : 'No pudimos completar la acción. Intente de nuevo.'
          }
        />
      )}
      <p role="status" className={styles.muted}>
        {message}
      </p>
      {test && (
        <div className={pushStyles.preview} aria-label="Vista del aviso de prueba">
          <strong>{test.notification.title}</strong>
          <span>{test.notification.body}</span>
        </div>
      )}
    </section>
  );
}
