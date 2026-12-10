import { useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useRouter } from '@tanstack/react-router';
import { Alert, Button, Input } from 'antd';
import { useState, type FormEvent } from 'react';
import { HOME_BY_ROLE } from '@/lib/auth/roles';
import { sessionQuery, signIn } from '@/lib/auth/session';
import { AccessLayout } from './AccessLayout';
import styles from './AccessLayout.module.css';

export default function LoginPage() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setBusy(true);
    setError(null);
    try {
      const field = (k: string) => {
        const v = form.get(k);
        return typeof v === 'string' ? v : '';
      };
      await signIn({ email: field('email'), password: field('password') });
      const session = await qc.fetchQuery({ ...sessionQuery, staleTime: 0 });
      const next = sessionStorage.getItem('prevenia:next');
      sessionStorage.removeItem('prevenia:next');
      // Only same-origin paths of the field area (the scanned QR); anything else goes to the role home.
      if (session?.role === 'field' && next && /^\/field(?:[/?#]|$)/.test(next)) {
        router.history.push(next);
        return;
      }
      await navigate({ to: session ? HOME_BY_ROLE[session.role] : '/public' });
    } catch (err) {
      setError(
        err instanceof Error && err.message === 'Correo o contraseña incorrectos.'
          ? 'El correo o la contraseña no coinciden. Revíselos e intente de nuevo.'
          : 'No pudimos iniciar sesión. Revise su conexión e intente de nuevo en unos minutos.',
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <AccessLayout title="Iniciar sesión">
      <p className={styles.description}>
        Entre con el correo y la contraseña de su cuenta para ver la información de su vivienda o su trabajo
        en la prevención de desastres.
      </p>
      <form onSubmit={(e) => void onSubmit(e)} className={styles.form} aria-label="Iniciar sesión">
        <div className={styles.field}>
          <label htmlFor="login-email">Correo electrónico</label>
          <Input id="login-email" name="email" type="email" autoComplete="username" required />
        </div>
        <div className={styles.field}>
          <label htmlFor="login-password">Contraseña</label>
          <Input.Password id="login-password" name="password" autoComplete="current-password" required />
        </div>
        {error && <Alert type="error" title={error} showIcon />}
        <Button htmlType="submit" type="primary" block loading={busy}>
          Ingresar
        </Button>
      </form>
      <div className={styles.aside}>
        <p>
          <strong>¿Aún no tiene cuenta?</strong> Si un equipo de la Alcaldía visitó su vivienda, abra el
          enlace o escanee el código QR que le entregaron para crearla.
        </p>
        <Link to="/public" className={styles.link}>
          Ver el riesgo de mi barrio sin iniciar sesión
        </Link>
      </div>
    </AccessLayout>
  );
}
