import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import AuditLogPage from './AuditLogPage';
import { ConsentCapture } from './ConsentCapture';
import FieldVisitsPage from './FieldVisitsPage';

type Handler = {
  method: string;
  path: string;
  respond: (context: { request: Request }) => Response | Promise<Response>;
};
const http = {
  get: (path: string, respond: Handler['respond']): Handler => ({ method: 'GET', path, respond }),
  post: (path: string, respond: Handler['respond']): Handler => ({ method: 'POST', path, respond }),
};

function installHandlers(...handlers: Handler[]) {
  vi.mocked(globalThis.fetch).mockImplementation(async (input, init) => {
    const request =
      input instanceof Request ? input : new Request(new URL(String(input), 'http://localhost'), init);
    const handler = handlers.find(
      ({ method, path }) =>
        method === request.method && new URL(request.url).pathname === path.replace(/^\*/, ''),
    );
    if (!handler) throw new Error(`Solicitud inesperada en la prueba: ${request.method} ${request.url}`);
    return handler.respond({ request });
  });
}

function wrap(children: ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const root = createRootRoute({ component: () => <>{children}</> });
  const router = createRouter({
    routeTree: root,
    history: createMemoryHistory({ initialEntries: ['/'] }),
  });
  return render(
    <QueryClientProvider client={qc}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

const decision = (channel: 'sms' | 'whatsapp' | 'email', basis: string) => ({
  householdId: 'HOG-00001',
  channel,
  allowed: basis !== 'no_consent',
  basis,
  policyVersion: null,
  decidedAt: null,
});

describe('audit log page', () => {
  it('lists staff actions with readable labels and pages with the cursor', async () => {
    const requested: string[] = [];
    installHandlers(
      http.get('*/api/audit-log', ({ request }) => {
        const url = new URL(request.url);
        requested.push(url.search);
        const before = url.searchParams.get('before');
        return Response.json(
          before
            ? { items: [], nextCursor: null }
            : {
                items: [
                  {
                    id: 9,
                    actorId: 'u1',
                    actorEmail: 'admin@example.test',
                    actorRole: 'admin',
                    action: 'ingestions.publish',
                    entityType: 'ingestion',
                    entityId: 'e1',
                    ingestionId: null,
                    outcome: 'success',
                    details: { status: 200 },
                    createdAt: '2026-12-09T21:00:00Z',
                  },
                  {
                    id: 8,
                    actorId: 'u2',
                    actorEmail: 'planner@example.test',
                    actorRole: 'planner',
                    action: 'notifications.create',
                    entityType: null,
                    entityId: null,
                    ingestionId: null,
                    outcome: 'failure',
                    details: { status: 400 },
                    createdAt: '2026-12-09T20:00:00Z',
                  },
                ],
                nextCursor: 8,
              },
        );
      }),
    );
    wrap(<AuditLogPage />);
    expect(await screen.findByText('Publicó datos')).toBeInTheDocument();
    expect(screen.getByText('Con error')).toBeInTheDocument();
    expect(screen.getByText('admin@example.test')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Cargar más' }));
    await waitFor(() => expect(requested.some((q) => q.includes('before=8'))).toBe(true));
    const csv = screen.getByRole<HTMLAnchorElement>('link', { name: 'Descargar para Excel' });
    expect(new URL(csv.href).pathname).toBe('/api/audit-log.csv');
  });
});

describe('field visits page', () => {
  it('asks for a zone when the officer has none', async () => {
    installHandlers(http.get('*/api/field/assignment', () => Response.json({ zoneId: null })));
    wrap(<FieldVisitsPage />);
    expect(await screen.findByText(/Aún no tiene una zona asignada/)).toBeInTheDocument();
  });

  it('cannot save a visit until the location is captured', async () => {
    installHandlers(
      http.get('*/api/field/assignment', () => Response.json({ zoneId: 'ZI-01' })),
      http.get('*/api/visits', () =>
        Response.json([
          {
            id: 'pending:INM-00062',
            propertyId: 'INM-00062',
            status: 'pending',
            priority: 1,
            reason: 'Inmueble en nivel crítico',
            level: 'critical',
            neighborhood: 'Villa del Sol',
            approxAddress: 'Calle 47 # 44-6',
          },
        ]),
      ),
    );
    wrap(<FieldVisitsPage />);
    await userEvent.click(await screen.findByRole('button', { name: /Calle 47 # 44-6.*Registrar visita/ }));
    expect(screen.getByRole('button', { name: 'Guardar visita' })).toBeDisabled();
    expect(screen.getByText(/Es obligatoria/)).toBeInTheDocument();
  });
});

describe('consent capture (Ley 1581)', () => {
  it('requires reading the notice and records the answer with the notice version', async () => {
    let recorded: unknown;
    installHandlers(
      http.get('*/api/consent/policy', () =>
        Response.json({
          version: '2026-12-v1',
          purpose: 'risk_notifications',
          text: 'Autorizo de manera previa, expresa e informada… Ley 1581 de 2012.',
          textSha256: 'x'.repeat(64),
          effectiveFrom: '2026-12-01T00:00:00Z',
        }),
      ),
      http.get('*/api/properties/INM-00001/consents', () =>
        Response.json([
          {
            householdId: 'HOG-00001',
            people: 3,
            current: [
              decision('sms', 'imported'),
              decision('whatsapp', 'no_consent'),
              decision('email', 'no_consent'),
            ],
          },
        ]),
      ),
      http.post('*/api/consent/records', async ({ request }) => {
        recorded = await request.json();
        return Response.json(
          { id: 1, source: 'field_visit', recordedAt: '2026-12-09T21:00:00Z', ...(recorded as object) },
          { status: 201 },
        );
      }),
    );
    wrap(<ConsentCapture propertyId="INM-00001" visitId="11111111-1111-1111-1111-111111111111" />);
    expect(await screen.findByText(/Ley 1581/)).toBeInTheDocument();
    const whatsapp = screen.getByRole('group', { name: 'WhatsApp' });
    const accept = within(whatsapp).getByRole('button', { name: 'Sí acepta' });
    expect(accept).toBeDisabled();
    await userEvent.click(screen.getByRole('checkbox', { name: /Leí el aviso completo/ }));
    await userEvent.click(accept);
    expect(await screen.findByText('Respuesta guardada.')).toBeInTheDocument();
    expect(recorded).toEqual({
      householdId: 'HOG-00001',
      channel: 'whatsapp',
      accepted: true,
      policyVersion: '2026-12-v1',
      visitId: '11111111-1111-1111-1111-111111111111',
    });
  });
});
