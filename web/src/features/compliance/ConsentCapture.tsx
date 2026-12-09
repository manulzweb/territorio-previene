import { useState } from 'react';
import { type ConsentChannel, useConsentPolicy, usePropertyHouseholds, useRecordConsent } from './api';
import { Button, ErrorNotice, Loading, Notice } from './ui';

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

  if (policy.isPending || households.isPending) return <Loading label="Cargando aviso de privacidad…" />;
  if (policy.isError) return <ErrorNotice error={policy.error} />;
  if (households.isError) return <ErrorNotice error={households.error} />;
  if (households.data.length === 0)
    return <p className="text-sm text-slate-500">Este inmueble no tiene hogares registrados.</p>;

  return (
    <div className="flex flex-col gap-3">
      <details className="rounded-md border border-slate-200 bg-slate-50 p-3" open>
        <summary className="cursor-pointer text-sm font-semibold text-slate-900">
          Aviso de privacidad (versión {policy.data.version})
        </summary>
        <p className="mt-2 text-sm leading-relaxed text-slate-800">{policy.data.text}</p>
      </details>
      <label className="flex items-start gap-2 text-sm text-slate-800">
        <input
          type="checkbox"
          className="mt-1 h-4 w-4"
          checked={read}
          onChange={(e) => setRead(e.target.checked)}
        />
        Leí el aviso completo a la persona del hogar y respondió libremente.
      </label>
      {record.isError && <ErrorNotice error={record.error} />}
      {record.isSuccess && <Notice tone="success">Respuesta registrada.</Notice>}
      <ul className="flex flex-col gap-3">
        {households.data.map((h) => (
          <li key={h.householdId} className="rounded-md border border-slate-200 p-3">
            <p className="text-sm font-semibold text-slate-900">
              Hogar {h.householdId}
              {h.people ? <span className="font-normal text-slate-500"> · {h.people} personas</span> : null}
            </p>
            <div className="mt-2 grid gap-2 sm:grid-cols-3">
              {h.current.map((d) => (
                <fieldset key={d.channel} className="rounded border border-slate-200 p-2">
                  <legend className="px-1 text-xs font-medium text-slate-700">
                    {CHANNEL_LABEL[d.channel]}
                  </legend>
                  <p className="mb-2 text-xs text-slate-500">Hoy: {BASIS_LABEL[d.basis]}</p>
                  <div className="flex gap-2">
                    <Button
                      className="flex-1 px-2"
                      disabled={!read || record.isPending}
                      onClick={() =>
                        record.mutate({
                          householdId: h.householdId,
                          channel: d.channel,
                          accepted: true,
                          policyVersion: policy.data.version,
                          visitId,
                        })
                      }
                    >
                      Autoriza
                    </Button>
                    <Button
                      variant="secondary"
                      className="flex-1 px-2"
                      disabled={!read || record.isPending}
                      onClick={() =>
                        record.mutate({
                          householdId: h.householdId,
                          channel: d.channel,
                          accepted: false,
                          policyVersion: policy.data.version,
                          visitId,
                        })
                      }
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
