import { useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { useState, type FormEvent } from 'react';
import { HOME_BY_ROLE } from '@/lib/auth/roles';
import { sessionQuery, signIn } from '@/lib/auth/session';
import { Button } from '@/ui/Button';

export default function LoginPage() {
  const qc = useQueryClient();
  const navigate = useNavigate();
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
      await navigate({ to: session ? HOME_BY_ROLE[session.role] : '/public' });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo iniciar sesión.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid-bg relative flex min-h-full items-center justify-center overflow-hidden p-4">
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-80 bg-[radial-gradient(ellipse_at_top,rgb(34_184_214/0.14),transparent_65%)]"
        aria-hidden
      />
      <div className="relative w-full max-w-sm">
        <div className="mb-6 text-center">
          <span className="mx-auto mb-4 grid size-10 place-items-center rounded-lg border border-accent-500/50 bg-accent-500/10">
            <span className="size-3 rotate-45 border border-accent-300" />
          </span>
          <h1 className="text-xl font-semibold tracking-tight text-ink-100">PrevIA · Territorio Previene</h1>
          <p className="mt-1 text-sm text-ink-300">Gestión del riesgo de desastres en Barranquilla</p>
        </div>
        <form onSubmit={(e) => void onSubmit(e)} className="panel space-y-4 p-6" aria-label="Iniciar sesión">
          <div className="space-y-1.5">
            <label htmlFor="email" className="text-xs font-medium text-ink-200">
              Correo electrónico
            </label>
            <input id="email" name="email" type="email" autoComplete="username" required className="field" />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="password" className="text-xs font-medium text-ink-200">
              Contraseña
            </label>
            <input
              id="password"
              name="password"
              type="password"
              autoComplete="current-password"
              required
              className="field"
            />
          </div>
          {error && (
            <p
              role="alert"
              className="rounded-md border border-risk-critical/40 bg-risk-critical/10 px-3 py-2 text-sm text-rose-200"
            >
              {error}
            </p>
          )}
          <Button type="submit" variant="primary" className="w-full" loading={busy}>
            Ingresar
          </Button>
        </form>
        <p className="mt-4 text-center text-sm text-ink-400">
          ¿Solo quiere consultar su barrio?{' '}
          <Link to="/public" className="text-accent-300 hover:underline">
            Consulta pública
          </Link>
        </p>
      </div>
    </div>
  );
}
