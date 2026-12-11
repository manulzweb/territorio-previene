import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import alerts from './fixtures/alerts.json';
import family from './fixtures/family-profile.json';
import indicators from './fixtures/indicators.json';
import draft from './fixtures/notification-draft.json';
import planZone from './fixtures/plan.ZI-05.json';
import plan from './fixtures/plan.json';
import { renderApp } from './renderApp';

const T = { timeout: 5000 };

describe('P-01 reduction target in Indicators', () => {
  it('shows the engine figures without simulating, labelled as projected scenario', async () => {
    renderApp('/planner/indicators', 'planner');
    const section = await screen.findByRole('region', { name: 'Meta de reducción' }, T);
    const t = indicators.reductionTarget;
    expect(section).toHaveTextContent('Proyección');
    expect(within(section).getByText('Críticos que bajan de nivel').parentElement).toHaveTextContent(
      String(t.criticalLowered),
    );
    expect(within(section).getByText('Críticos atendidos').parentElement).toHaveTextContent(
      `${t.criticalMitigated} se mitigan con obras · ${t.criticalRelocated} se reubican`,
    );
    // People and vulnerable groups are never displayed (src/config/privacy.ts).
    expect(section).not.toHaveTextContent('Personas que salen de riesgo crítico');
    expect(section).not.toHaveTextContent('discapacidad');
    expect(screen.queryByText('Personas por nivel')).not.toBeInTheDocument();
    expect(screen.queryByText('Personas vulnerables en riesgo crítico hoy')).not.toBeInTheDocument();
    // Official sample: 408 / 315 / 121 / 66
    const levels = screen.getByRole('region', { name: 'Inmuebles por nivel' });
    for (const n of ['408', '315', '121', '66']) expect(levels).toHaveTextContent(n);
  });
});

describe('P-04 full plan by zone', () => {
  it('shows the zone name, hazard and map link; selecting a zone lists its covered properties', async () => {
    renderApp('/planner/plan', 'planner');
    const first = plan[0]!;
    expect(first.zoneId).toBe('ZI-05');
    expect(await screen.findByText(first.zoneName, undefined, T)).toBeInTheDocument();
    const user = userEvent.setup();
    await user.click(
      screen.getByRole('button', { name: `${first.zoneName}: ver plan de la zona ${first.zoneId}` }),
    );
    expect(
      await screen.findByRole('region', { name: `Inmuebles cubiertos en ${first.zoneId}` }, T),
    ).toBeInTheDocument();
    const comparison = screen.getByRole('table', { name: 'Comparación de mitigar y reubicar' });
    expect(within(comparison).getByRole('columnheader', { name: 'Mitigar' })).toBeVisible();
    expect(within(comparison).getByRole('columnheader', { name: 'Reubicar' })).toBeVisible();
    expect(within(comparison).queryByRole('row', { name: /Personas que salen de crítico/ })).toBeNull();
    expect(within(comparison).getByRole('row', { name: /Inmuebles que salen de crítico/ })).toBeVisible();
    const zoneLink = screen.getByRole('link', { name: `Ver en el mapa: zona ${first.zoneId}` });
    expect(zoneLink).toHaveAttribute('href', expect.stringContaining(`zoneId=${first.zoneId}`));
    const propertyLinks = screen.getAllByRole('link', { name: /Ver INM-\d+ en el mapa/ });
    expect(propertyLinks).toHaveLength(planZone.details.length);
    expect(propertyLinks[0]).toHaveAttribute('href', expect.stringMatching(/sel=INM-\d+/));
  });
});

describe('P-02 rain alerts and simulated notifications', () => {
  it('lists computed rain alerts and creates, previews and approves a simulated notification', async () => {
    const { api } = renderApp('/planner/communications', 'planner');
    // Only active alerts can be prepared; historical peaks are listed folded, without an action.
    expect((await screen.findAllByRole('button', { name: 'Preparar alerta' }, T)).length).toBe(
      alerts.filter((a) => a.active).length,
    );
    const user = userEvent.setup();
    await user.click(screen.getAllByRole('button', { name: 'Preparar alerta' })[0]!);
    await user.click(await screen.findByRole('button', { name: 'Crear borrador' }));
    const preview = await screen.findByLabelText('Vista previa del mensaje');
    expect(preview).toHaveTextContent('PRUEBA');
    expect(screen.getByText(/hogares de la zona/)).toHaveTextContent(
      `${draft.householdsEligible} de ${draft.householdsTotal}`,
    );
    await user.click(screen.getByRole('button', { name: /Aprobar y enviar/ }));
    expect(await screen.findByText(/Envío simulado registrado/)).toBeInTheDocument();
    expect(api.calls.some((c) => c.method === 'POST' && c.path === '/api/notifications')).toBe(true);
  });
  it('admin sees alerts but cannot prepare notifications', async () => {
    renderApp('/planner/communications', 'admin');
    await screen.findByRole('region', { name: 'Zonas con alerta' }, T);
    await screen.findAllByText(alerts[0]!.zoneName, undefined, T);
    expect(screen.queryByRole('button', { name: 'Preparar alerta' })).toBeNull();
  });
});

describe('P-03 family sheet', () => {
  it('shows level, what to do and consent; printable; no technical score', async () => {
    renderApp('/family', 'family');
    const sheet = await screen.findByRole('article', { name: 'Su vivienda' }, T);
    for (const t of family.whatToDo) expect(within(sheet).getByText(t)).toBeInTheDocument();
    expect(within(sheet).getByRole('button', { name: 'Imprimir esta página' })).toBeInTheDocument();
    expect(sheet).not.toHaveTextContent(/puntaje/i);
    const user = userEvent.setup();
    const sw = within(sheet).getByRole('switch', { name: 'Aceptar mensajes de aviso por SMS' });
    expect(sw).toBeChecked();
    await user.click(sw);
    await waitFor(() =>
      expect(
        within(sheet).getByRole('switch', { name: 'Aceptar mensajes de aviso por SMS' }),
      ).not.toBeChecked(),
    );
  });
  it('registers a mobile number with a one-time code and shows only the masked number', async () => {
    renderApp('/family', 'family');
    const sheet = await screen.findByRole('article', { name: 'Su vivienda' }, T);
    const user = userEvent.setup();
    await user.type(await within(sheet).findByLabelText('Número de celular', undefined, T), '300 123 4567');
    await user.click(within(sheet).getByRole('button', { name: 'Enviarme el código' }));
    expect(
      await within(sheet).findByText(/Modo de demostración: no se envió ningún mensaje/, undefined, T),
    ).toBeInTheDocument();
    await user.type(within(sheet).getByLabelText('Código de 6 números'), '000000');
    await user.click(within(sheet).getByRole('button', { name: 'Confirmar mi número' }));
    expect(await within(sheet).findByText(/Código incorrecto/, undefined, T)).toBeInTheDocument();
    await user.clear(within(sheet).getByLabelText('Código de 6 números'));
    await user.type(within(sheet).getByLabelText('Código de 6 números'), '123456');
    await user.click(within(sheet).getByRole('button', { name: 'Confirmar mi número' }));
    expect(await within(sheet).findByText('+57 *** *** 4567', undefined, T)).toBeInTheDocument();
    expect(within(sheet).getByText('Confirmado')).toBeInTheDocument();
    expect(sheet).not.toHaveTextContent('3001234567');
    await user.click(within(sheet).getByRole('button', { name: 'Quitar mi número' }));
    expect(await within(sheet).findByLabelText('Número de celular', undefined, T)).toBeInTheDocument();
  });
  it('turns browser alerts on with a click, sends a test alert and turns them off', async () => {
    const { api } = renderApp('/family', 'family');
    const sheet = await screen.findByRole('article', { name: 'Su vivienda' }, T);
    const user = userEvent.setup();
    const toggle = await within(sheet).findByRole('switch', { name: /Avisos en este celular/ }, T);
    expect(toggle).not.toBeChecked();
    expect(within(sheet).queryByRole('button', { name: 'Enviar aviso de prueba' })).toBeNull();
    // Nothing is requested until the person clicks.
    expect(api.calls.some((c) => c.path.endsWith('/family/push/subscribe'))).toBe(false);
    await user.click(toggle);
    expect(await within(sheet).findByText(/Le avisaremos en este celular/, undefined, T)).toBeInTheDocument();
    await waitFor(() =>
      expect(within(sheet).getByRole('switch', { name: /Avisos en este celular/ })).toBeChecked(),
    );
    await user.click(within(sheet).getByRole('button', { name: 'Enviar aviso de prueba' }));
    expect(await within(sheet).findByLabelText('Vista del aviso de prueba', undefined, T)).toHaveTextContent(
      'Aviso de prueba',
    );
    await user.click(within(sheet).getByRole('switch', { name: /Avisos en este celular/ }));
    expect(await within(sheet).findByText(/Ya no le enviaremos avisos/, undefined, T)).toBeInTheDocument();
    expect(within(sheet).queryByRole('button', { name: 'Enviar aviso de prueba' })).toBeNull();
  });
  it('rejects a number that is not a Colombian mobile', async () => {
    renderApp('/family', 'family');
    const sheet = await screen.findByRole('article', { name: 'Su vivienda' }, T);
    const user = userEvent.setup();
    await user.type(await within(sheet).findByLabelText('Número de celular', undefined, T), '6012345678');
    await user.click(within(sheet).getByRole('button', { name: 'Enviarme el código' }));
    expect(
      await within(sheet).findByText(/celular colombiano de 10 dígitos/, undefined, T),
    ).toBeInTheDocument();
  });
  it('a planner cannot open the family sheet', async () => {
    renderApp('/family', 'planner');
    expect(await screen.findByText('Sin permiso', undefined, T)).toBeInTheDocument();
  });
});

describe('role guards', () => {
  it('field cannot open administration', async () => {
    renderApp('/admin', 'field');
    expect(await screen.findByText('Sin permiso', undefined, T)).toBeInTheDocument();
  });
  it('anonymous users are sent to login', async () => {
    renderApp('/planner/plan', null);
    expect(await screen.findByRole('button', { name: 'Ingresar' }, T)).toBeInTheDocument();
  });
});
