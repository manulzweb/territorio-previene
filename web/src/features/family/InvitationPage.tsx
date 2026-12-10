import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useLocation, useNavigate } from '@tanstack/react-router';
import { Alert, Button, Checkbox, Input } from 'antd';
import { type FormEvent, useEffect, useState } from 'react';
import { formatDateTime } from '@/config/format';
import { ApiError, api, unwrap } from '@/lib/api/client';
import { sessionQuery, signIn } from '@/lib/auth/session';
import { AccessLayout } from '@/features/auth/AccessLayout';
import { invitationStatusQuery } from '@/features/qr/api';
import styles from '@/features/auth/AccessLayout.module.css';

const STORAGE_KEY = 'prevenia:invitation';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Reads the one-time token from the QR link (`#invitation=`) and removes it from the address bar and history,
 * keeping it in sessionStorage only so a reload during signup does not lose it.
 */
function useInvitationToken(hash: string): string | null {
  const navigate = useNavigate();
  const [token] = useState<string | null>(() => {
    const fromHash = new URLSearchParams(hash.replace(/^#/, '')).get('invitation');
    const candidate = fromHash ?? sessionStorage.getItem(STORAGE_KEY);
    return candidate && UUID.test(candidate) ? candidate : null;
  });
  useEffect(() => {
    if (token) sessionStorage.setItem(STORAGE_KEY, token);
    if (window.location.hash) void navigate({ to: '/family/invitation', hash: '', replace: true });
  }, [token, navigate]);
  return token;
}

export default function InvitationPage() {
  const hash = useLocation({ select: (location) => location.hash });
  const token = useInvitationToken(hash);
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [accountCreated, setAccountCreated] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const check = useQuery({ ...invitationStatusQuery(token), enabled: Boolean(token) });
  const signup = useMutation({
    mutationFn: async ({ email, name, password }: { email: string; name: string; password: string }) => {
      if (!token) throw new Error('El enlace de invitación está incompleto.');
      unwrap(
        await api.POST('/invitations/{token}/signup', {
          params: { path: { token } },
          body: { email, name, password },
        }),
      );
      sessionStorage.removeItem(STORAGE_KEY);
      setAccountCreated(true);
      await signIn({ email, password });
      await queryClient.fetchQuery({ ...sessionQuery, staleTime: 0 });
      await navigate({ to: '/family', replace: true });
    },
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!accepted) return;
    const form = new FormData(event.currentTarget);
    const [name, email, password] = ['name', 'email', 'password'].map((key) => form.get(key));
    if (typeof name === 'string' && typeof email === 'string' && typeof password === 'string') {
      signup.mutate({ name, email, password });
    }
  }

  const expired = signup.error instanceof ApiError && signup.error.status === 410;
  const errorText = !signup.error
    ? null
    : signup.error instanceof ApiError && signup.error.status === 409
      ? 'Ya existe una cuenta con ese correo. Inicie sesión con él o use otro correo.'
      : signup.error instanceof ApiError && signup.error.status === 400
        ? 'Revise los datos: el correo debe ser válido y la contraseña tener al menos 10 caracteres.'
        : 'No pudimos crear la cuenta. Revise su conexión e intente de nuevo.';
  const rateLimited = check.error instanceof ApiError && check.error.status === 429;
  const invalid = !token || expired || (check.isSuccess && !check.data.valid);
  return (
    <AccessLayout title="Cree su cuenta familiar">
      {invalid ? (
        <Alert
          type="error"
          showIcon
          title="Este código ya no funciona"
          description="Puede que ya se haya usado, haya vencido o lo hayan reemplazado por uno nuevo. Pida otra tarjeta al equipo de la Alcaldía que visitó su vivienda."
        />
      ) : accountCreated ? (
<<<<<<< HEAD
        <Alert
          type="success"
          title="Su cuenta está lista. Inicie sesión con su correo y contraseña para ver la información de su vivienda."
          showIcon
        />
=======
        <Alert type="success" title="Su cuenta fue creada. Estamos abriendo su ficha." showIcon />
      ) : rateLimited ? (
        <Alert type="warning" showIcon title="Demasiados intentos. Espere un minuto y escanee de nuevo." />
      ) : check.isPending || check.isError ? (
        <p className={styles.description} role="status">
          {check.isError
            ? 'No pudimos validar el código. Revise su conexión e intente de nuevo.'
            : 'Validando su invitación…'}
        </p>
>>>>>>> origin/develop
      ) : (
        <>
          <p className={styles.description}>
            Invitación válida{check.data.neighborhood ? ` para el barrio ${check.data.neighborhood}` : ''}
            {check.data.expiresAt ? `. Vence el ${formatDateTime(check.data.expiresAt)}.` : '.'} Cree su
            cuenta para ver el nivel de riesgo de su vivienda y qué hacer.
          </p>
          <form onSubmit={submit} className={styles.form}>
            <div className={styles.field}>
              <label htmlFor="invitation-name">Su nombre (opcional)</label>
              <Input id="invitation-name" name="name" autoComplete="name" maxLength={120} size="large" />
            </div>
            <div className={styles.field}>
              <label htmlFor="invitation-email">Correo electrónico</label>
              <Input
                id="invitation-email"
                name="email"
                autoComplete="email"
                inputMode="email"
                type="email"
                maxLength={254}
                size="large"
                required
              />
            </div>
            <div className={styles.field}>
              <label htmlFor="invitation-password">Contraseña</label>
              <Input.Password
                id="invitation-password"
                name="password"
                autoComplete="new-password"
                minLength={10}
                maxLength={128}
                size="large"
                required
                aria-describedby="invitation-password-hint"
              />
              <p id="invitation-password-hint" className={styles.hint}>
                Use al menos 10 caracteres. Anótela en un lugar seguro.
              </p>
            </div>
            <Checkbox checked={accepted} onChange={(e) => setAccepted(e.target.checked)}>
              Autorizo el tratamiento de mis datos personales para gestionar el riesgo de mi hogar, conforme a
              la Ley 1581 de 2012. Los avisos por SMS, WhatsApp o correo solo se activan si usted los acepta
              después, en su ficha, y puede retirarlos cuando quiera.
            </Checkbox>
            {errorText && !expired && <Alert type="error" title={errorText} showIcon />}
            <Button
              htmlType="submit"
              type="primary"
              block
              size="large"
              loading={signup.isPending}
              disabled={!accepted}
            >
              Crear cuenta
            </Button>
          </form>
        </>
      )}
      <Link to="/login" className={styles.link}>
        ¿Ya tiene cuenta? Inicie sesión
      </Link>
    </AccessLayout>
  );
}
