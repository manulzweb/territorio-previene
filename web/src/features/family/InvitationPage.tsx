import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link, useLocation, useNavigate } from '@tanstack/react-router';
import { Alert, Button, Input } from 'antd';
import { type FormEvent, useState } from 'react';
import { ApiError, api, unwrap } from '@/lib/api/client';
import { sessionQuery, signIn } from '@/lib/auth/session';
import { AccessLayout } from '@/features/auth/AccessLayout';
import styles from '@/features/auth/AccessLayout.module.css';

export default function InvitationPage() {
  const hash = useLocation({ select: (location) => location.hash });
  const token = new URLSearchParams(hash.replace(/^#/, '')).get('invitation');
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [accountCreated, setAccountCreated] = useState(false);
  const signup = useMutation({
    mutationFn: async ({ email, name, password }: { email: string; name: string; password: string }) => {
      if (!token) throw new Error('El enlace de invitación está incompleto.');
      unwrap(
        await api.POST('/invitations/{token}/signup', {
          params: { path: { token } },
          body: { email, name, password },
        }),
      );
      setAccountCreated(true);
      await signIn({ email, password });
      await queryClient.fetchQuery({ ...sessionQuery, staleTime: 0 });
      await navigate({ to: '/family', replace: true });
    },
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const [name, email, password] = ['name', 'email', 'password'].map((key) => form.get(key));
    if (typeof name === 'string' && typeof email === 'string' && typeof password === 'string') {
      signup.mutate({ name, email, password });
    }
  }

  const expired = signup.error instanceof ApiError && signup.error.status === 410;
  return (
    <AccessLayout title="Activar ficha familiar">
      {!token || expired ? (
        <Alert type="error" title="El enlace no está disponible. Solicite una nueva invitación." showIcon />
      ) : accountCreated ? (
        <Alert
          type="success"
          title="Su cuenta fue creada. Puede iniciar sesión con su correo y contraseña."
          showIcon
        />
      ) : (
        <form onSubmit={submit} className={styles.form}>
          <p className={styles.description}>
            Esta invitación le da acceso a la ficha de riesgo de su vivienda: el nivel de riesgo y qué hacer.
            Cree su cuenta con un correo y una contraseña.
          </p>
          <div className={styles.field}>
            <label htmlFor="invitation-name">Nombre</label>
            <Input id="invitation-name" name="name" autoComplete="name" maxLength={120} />
          </div>
          <div className={styles.field}>
            <label htmlFor="invitation-email">Correo electrónico</label>
            <Input
              id="invitation-email"
              name="email"
              autoComplete="email"
              type="email"
              maxLength={254}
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
              required
              aria-describedby="invitation-password-hint"
            />
            <p id="invitation-password-hint" className={styles.hint}>
              Mínimo 10 caracteres.
            </p>
          </div>
          {signup.error && <Alert type="error" title={signup.error.message} showIcon />}
          <Button htmlType="submit" type="primary" block loading={signup.isPending}>
            Crear cuenta
          </Button>
        </form>
      )}
      <Link to="/login" className={styles.link}>
        Iniciar sesión
      </Link>
    </AccessLayout>
  );
}
