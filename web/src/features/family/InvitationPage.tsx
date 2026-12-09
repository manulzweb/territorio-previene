import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link, useLocation, useNavigate } from '@tanstack/react-router';
import { type FormEvent, useState } from 'react';
import { ApiError, api, unwrap } from '@/lib/api/client';
import { sessionQuery, signIn } from '@/lib/auth/session';
import { Button } from '@/ui/Button';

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
    <main className="grid-bg flex min-h-screen items-center justify-center px-4 py-8">
      <section className="panel w-full max-w-md space-y-5 p-6">
        <h1 className="text-xl font-semibold">Activar ficha familiar</h1>
        {!token || expired ? (
          <p role="alert" className="text-sm text-rose-300">
            El enlace no está disponible. Solicite una nueva invitación.
          </p>
        ) : accountCreated ? (
          <p className="text-sm">Su cuenta fue creada. Puede iniciar sesión con su correo y contraseña.</p>
        ) : (
          <form onSubmit={submit} className="space-y-4">
            <label className="block text-sm">
              Nombre
              <input name="name" className="field mt-1" autoComplete="name" maxLength={120} />
            </label>
            <label className="block text-sm">
              Correo
              <input
                name="email"
                className="field mt-1"
                autoComplete="email"
                type="email"
                maxLength={254}
                required
              />
            </label>
            <label className="block text-sm">
              Contraseña
              <input
                name="password"
                className="field mt-1"
                autoComplete="new-password"
                type="password"
                minLength={10}
                maxLength={128}
                required
              />
            </label>
            <Button type="submit" disabled={signup.isPending}>
              Crear cuenta
            </Button>
            {signup.error && (
              <p role="alert" className="text-sm text-rose-300">
                {signup.error.message}
              </p>
            )}
          </form>
        )}
        <Link to="/login" className="inline-block text-sm text-accent-300 hover:underline">
          Iniciar sesión
        </Link>
      </section>
    </main>
  );
}
