import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { DispatchButton } from '@/features/messages/DispatchButton';
import UsersPage from './UsersPage';

type Call = { method: string; path: string; body?: unknown };

function fakeApi(routes: Record<string, (call: Call) => unknown>) {
  const calls: Call[] = [];
  vi.mocked(globalThis.fetch).mockImplementation(async (input, init) => {
    const request =
      input instanceof Request ? input : new Request(new URL(String(input), 'http://localhost'), init);
    const text = request.method === 'GET' ? '' : await request.text();
    const call: Call = {
      method: request.method,
      path: new URL(request.url).pathname.replace(/^.*\/api/, ''),
      body: text ? JSON.parse(text) : undefined,
    };
    calls.push(call);
    const route = routes[`${call.method} ${call.path}`];
    if (!route) throw new Error(`Solicitud inesperada: ${call.method} ${call.path}`);
    return Response.json(route(call), {
      status: call.method === 'POST' && call.path === '/users' ? 201 : 200,
    });
  });
  return calls;
}

function wrap(ui: React.ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
}

const admin = {
  id: 'a1',
  email: 'admin@example.test',
  name: 'Admin',
  role: 'admin',
  zoneId: null,
  active: true,
};
const field = {
  id: 'f1',
  email: 'campo@example.test',
  name: 'Campo',
  role: 'field',
  zoneId: 'ZD-01',
  active: true,
};

describe('users page (admin)', () => {
  it('lists users and blocks deactivating another admin', async () => {
    fakeApi({ 'GET /users': () => [admin, field] });
    wrap(<UsersPage />);
    expect(await screen.findByText('campo@example.test')).toBeInTheDocument();
    const buttons = screen.getAllByRole('button', { name: 'Desactivar' });
    expect(buttons[0]).toBeDisabled();
    expect(buttons[1]).toBeEnabled();
  });

  it('deactivates and restores a staff user', async () => {
    let active = true;
    const calls = fakeApi({
      'GET /users': () => [admin, { ...field, active }],
      'POST /users/f1/deactivate': () => ((active = false), { ...field, active }),
      'POST /users/f1/restore': () => ((active = true), { ...field, active }),
    });
    const user = userEvent.setup();
    wrap(<UsersPage />);
    await user.click((await screen.findAllByRole('button', { name: 'Desactivar' }))[1]!);
    await user.click((await screen.findAllByRole('button', { name: 'Desactivar' })).at(-1)!);
    const restore = await screen.findByRole('button', { name: 'Restaurar' });
    await user.click(restore);
    await waitFor(() => expect(calls.some((c) => c.path === '/users/f1/restore')).toBe(true));
    expect(calls.some((c) => c.path === '/users/f1/deactivate')).toBe(true);
  });

  it('creates a user with the chosen role', async () => {
    const calls = fakeApi({
      'GET /users': () => [admin],
      'POST /users': () => ({ ...field, id: 'n1', email: 'nuevo@example.test' }),
    });
    const user = userEvent.setup();
    wrap(<UsersPage />);
    await user.click(await screen.findByRole('button', { name: 'Nuevo usuario' }));
    await user.type(await screen.findByLabelText('Correo'), 'nuevo@example.test');
    await user.click(screen.getByRole('button', { name: 'Crear usuario' }));
    await waitFor(() => expect(calls.find((c) => c.method === 'POST' && c.path === '/users')).toBeTruthy());
    expect(calls.find((c) => c.path === '/users' && c.method === 'POST')?.body).toMatchObject({
      email: 'nuevo@example.test',
      role: 'planner',
    });
  });
});

describe('message dispatch dialog', () => {
  it('queues messages for the chosen zone and channels and reports consent skips', async () => {
    const calls = fakeApi({
      'GET /zones': () => ({
        type: 'FeatureCollection',
        features: [{ type: 'Feature', geometry: null, properties: { zoneId: 'ZD-02', zoneName: 'Rebolo' } }],
      }),
      'POST /messages/dispatch': () => ({
        id: 'd1',
        zoneId: 'ZD-02',
        zoneName: 'Rebolo',
        channels: ['email'],
        notificationId: null,
        simulated: true,
        householdsTotal: 10,
        messagesQueued: 6,
        skippedWithoutConsent: 4,
        byLevel: {},
        createdAt: '2026-12-10T10:00:00Z',
      }),
    });
    const user = userEvent.setup();
    wrap(<DispatchButton />);
    await user.click(screen.getByRole('button', { name: 'Nuevo envío' }));
    await user.click(await screen.findByLabelText('Zona'));
    await user.click(await screen.findByText('ZD-02 · Rebolo'));
    await user.click(screen.getByRole('button', { name: 'Encolar mensajes' }));
    expect(await screen.findByText(/6 mensajes en cola para Rebolo/)).toBeInTheDocument();
    expect(screen.getByText(/4 omitidos por no tener consentimiento/)).toBeInTheDocument();
    expect(calls.find((c) => c.path === '/messages/dispatch')?.body).toMatchObject({
      zoneId: 'ZD-02',
      channels: ['email'],
    });
  });
});
