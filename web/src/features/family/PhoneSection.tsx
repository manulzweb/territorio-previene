import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert } from 'antd';
import { useState } from 'react';
import { ApiError, api, unwrap } from '@/lib/api/client';
import { queries } from '@/lib/api/queries';
import type { components } from '@/lib/api/schema';
import styles from './FamilyPage.module.css';

type CodeSent = components['schemas']['PhoneCodeSent'];

const errorText = (error: unknown) =>
  error instanceof ApiError
    ? error.message
    : 'No pudimos completar el paso. Revise su conexión e intente de nuevo.';

/**
 * "Su celular para los avisos": the household registers a mobile number and confirms it with a code,
 * so SMS and WhatsApp alerts can really reach it. Plain words, one step at a time.
 */
export default function PhoneSection() {
  const qc = useQueryClient();
  const status = useQuery(queries.familyPhone());
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [channel, setChannel] = useState<'sms' | 'whatsapp'>('sms');
  const [sent, setSent] = useState<CodeSent | null>(null);
  const [changing, setChanging] = useState(false);
  const refresh = (data: components['schemas']['FamilyPhoneStatus']) =>
    qc.setQueryData(queries.familyPhone().queryKey, data);

  const request = useMutation({
    mutationFn: async (via: 'sms' | 'whatsapp') =>
      unwrap(await api.POST('/family/phone/request-code', { body: { phone, channel: via } })),
    onSuccess: (data) => {
      setSent(data);
      setCode('');
    },
  });
  const confirm = useMutation({
    mutationFn: async () => unwrap(await api.POST('/family/phone/confirm', { body: { code } })),
    onSuccess: (data) => {
      refresh(data);
      setSent(null);
      setPhone('');
      setCode('');
      setChanging(false);
    },
  });
  const remove = useMutation({
    mutationFn: async () => unwrap(await api.DELETE('/family/phone')),
    onSuccess: (data) => {
      refresh(data);
      setSent(null);
      setChanging(false);
    },
  });

  if (status.isPending) return null;
  if (status.error || !status.data) return null; // The page still works without this section.
  const registered = status.data.phone;
  const editing = !registered || changing;
  // Only offer the channels the server can deliver right now (older servers don't say: offer both).
  const channels: readonly ('sms' | 'whatsapp')[] = status.data.channels?.length
    ? status.data.channels
    : ['sms', 'whatsapp'];
  const via = channels.includes(channel) ? channel : (channels[0] ?? 'sms');

  return (
    <section aria-labelledby="phone-title" className={`${styles.card} no-print`}>
      <h2 id="phone-title">Su celular para los avisos</h2>
      <p className={styles.muted}>
        Para que los mensajes de texto y de WhatsApp lleguen a usted, escriba su número de celular y
        confírmelo con un código que le enviaremos. Solo lo usamos para avisos de riesgo.
      </p>

      {registered && !changing && (
        <div role="status">
          <p>
            <strong>{registered.masked}</strong> <span className={styles.badge}>Confirmado</span>
          </p>
          <div className={styles.row}>
            <button type="button" className={styles.print} onClick={() => setChanging(true)}>
              Cambiar número
            </button>
            <button
              type="button"
              className={styles.danger}
              disabled={remove.isPending}
              onClick={() => remove.mutate()}
            >
              Quitar mi número
            </button>
          </div>
        </div>
      )}

      {editing && !sent && (
        <form
          className={styles.form}
          onSubmit={(e) => {
            e.preventDefault();
            request.mutate(via);
          }}
        >
          <label htmlFor="family-phone">Número de celular</label>
          <input
            id="family-phone"
            className={styles.input}
            type="tel"
            inputMode="tel"
            autoComplete="tel-national"
            placeholder="300 123 4567"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
          {channels.length > 1 ? (
            <fieldset className={styles.choice}>
              <legend>¿Cómo quiere recibir el código?</legend>
              <label>
                <input
                  type="radio"
                  name="code-channel"
                  checked={via === 'sms'}
                  onChange={() => setChannel('sms')}
                />{' '}
                Mensaje de texto
              </label>
              <label>
                <input
                  type="radio"
                  name="code-channel"
                  checked={via === 'whatsapp'}
                  onChange={() => setChannel('whatsapp')}
                />{' '}
                WhatsApp
              </label>
            </fieldset>
          ) : (
            <p className={styles.muted}>
              Le enviaremos el código por {via === 'sms' ? 'mensaje de texto' : 'WhatsApp'}.
            </p>
          )}
          <div className={styles.row}>
            <button
              type="submit"
              className={styles.primary}
              disabled={request.isPending || phone.trim().length < 10}
            >
              {request.isPending ? 'Enviando…' : 'Enviarme el código'}
            </button>
            {changing && (
              <button type="button" className={styles.print} onClick={() => setChanging(false)}>
                Cancelar
              </button>
            )}
          </div>
        </form>
      )}

      {editing && sent && (
        <form
          className={styles.form}
          onSubmit={(e) => {
            e.preventDefault();
            confirm.mutate();
          }}
        >
          <p role="status">
            {sent.mode === 'simulation'
              ? `Modo de demostración: no se envió ningún mensaje. Su código de prueba es ${sent.demoCode}.`
              : `Le enviamos un código de 6 números al ${sent.masked}. Vence en 10 minutos.`}
          </p>
          <label htmlFor="family-code">Código de 6 números</label>
          <input
            id="family-code"
            className={styles.input}
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
          />
          <div className={styles.row}>
            <button
              type="submit"
              className={styles.primary}
              disabled={confirm.isPending || code.length !== 6}
            >
              {confirm.isPending ? 'Confirmando…' : 'Confirmar mi número'}
            </button>
            <button
              type="button"
              className={styles.print}
              onClick={() => {
                setSent(null);
                confirm.reset();
              }}
            >
              Cambiar el número
            </button>
          </div>
        </form>
      )}

      {(request.error || confirm.error || remove.error) && (
        <Alert type="error" showIcon title={errorText(request.error ?? confirm.error ?? remove.error)} />
      )}
    </section>
  );
}
