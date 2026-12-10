import { Alert, Button, Checkbox, Empty } from 'antd';
import { useState } from 'react';
import { LoadingState } from '@/ui/states';
import { type ConsentChannel, useConsentPolicy, usePropertyHouseholds, useRecordConsent } from './api';
import styles from './ConsentCapture.module.css';

const CHANNEL_LABEL: Record<ConsentChannel, string> = { sms: 'SMS', whatsapp: 'WhatsApp', email: 'Correo' };
const BASIS_LABEL = {
  explicit: 'Autorizó',
  imported: 'Autorización del censo',
  revoked: 'No autorizó',
  outdated_policy: 'Autorizó con un aviso anterior',
  no_consent: 'Sin autorización',
  household_not_found: 'Hogar no encontrado',
} as const;

/**
 * Ley 1581 de 2012: read the privacy notice to each household of the property and record its answer per channel.
 * The answer is optional and never conditions any support; a "no" is recorded as a refusal.
 */
export function ConsentCapture({ propertyId, visitId }: { propertyId: string; visitId?: string }) {
  const policy = useConsentPolicy();
  const households = usePropertyHouseholds(propertyId);
  const record = useRecordConsent();
  const [read, setRead] = useState(false);

  if (policy.isPending || households.isPending) return <LoadingState label="Cargando aviso de privacidad…" />;
  if (policy.isError || households.isError) {
    const error = policy.error ?? households.error;
    return (
      <Alert
        type="error"
        title={error instanceof Error ? error.message : 'No se pudo cargar el aviso de privacidad.'}
        showIcon
      />
    );
  }
  if (households.data.length === 0) {
    return (
      <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Este inmueble no tiene hogares registrados." />
    );
  }

  function respond(householdId: string, channel: ConsentChannel, accepted: boolean, policyVersion: string) {
    record.mutate({ householdId, channel, accepted, policyVersion, visitId });
  }

  return (
    <div className={styles.capture}>
      <details className={styles.notice} open>
        <summary>Aviso de privacidad (versión {policy.data.version})</summary>
        <p>{policy.data.text}</p>
      </details>
      <Checkbox checked={read} onChange={(event) => setRead(event.target.checked)}>
        Leí el aviso completo a la persona del hogar y respondió libremente.
      </Checkbox>
      {record.isError && <Alert type="error" title={record.error.message} showIcon />}
      {record.isSuccess && <Alert type="success" title="Respuesta registrada." showIcon />}
      <ul className={styles.households}>
        {households.data.map((household) => (
          <li key={household.householdId}>
            <p>
              <strong>Hogar {household.householdId}</strong>
              {household.people ? <span> · {household.people} personas</span> : null}
            </p>
            <div className={styles.channels}>
              {household.current.map(({ channel, basis }) => (
                <fieldset key={channel}>
                  <legend>{CHANNEL_LABEL[channel]}</legend>
                  <p>Hoy: {BASIS_LABEL[basis]}</p>
                  <div className={styles.actions}>
                    <Button
                      type="primary"
                      disabled={!read || record.isPending}
                      onClick={() => respond(household.householdId, channel, true, policy.data.version)}
                    >
                      Autoriza
                    </Button>
                    <Button
                      disabled={!read || record.isPending}
                      onClick={() => respond(household.householdId, channel, false, policy.data.version)}
                    >
                      No autoriza
                    </Button>
                  </div>
                </fieldset>
              ))}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
