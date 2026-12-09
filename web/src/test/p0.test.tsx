import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import alertas from '@/mocks/data/alertas.json';
import comunicaciones from '@/mocks/data/comunicaciones_zonas.json';
import familia from '@/mocks/data/familia_ficha.json';
import indicadores from '@/mocks/data/indicadores.json';
import plan from '@/mocks/data/plan.json';
import { renderApp } from './renderApp';

vi.mock('@/features/territorio/components/TerritorioMap', () => ({
  default: () => <div data-testid="map" />,
}));

describe('P-01 meta de reducción en Indicadores', () => {
  it('se muestra sin pulsar «Simular», con cifras del backend y rótulo de escenario proyectado', async () => {
    renderApp('/planificador/indicadores', 'planificador@demo.test');
    const section = await screen.findByRole('region', { name: 'Meta de reducción' }, { timeout: 5000 });
    const m = indicadores.metaReduccion;
    expect(section).toHaveTextContent('Escenario proyectado');
    const stat = within(section).getByText('Críticos que bajan de nivel').closest('.ant-statistic');
    expect(stat).toHaveTextContent(String(m.criticosQueBajan));
    expect(
      within(section).getByText('Personas que bajan de nivel').closest('.ant-statistic'),
    ).toHaveTextContent(String(m.personasQueBajan));
  });
});

describe('P-04 plan por zona completo', () => {
  it('muestra el nombre de la zona, la amenaza y el enlace al mapa; al expandir lista los inmuebles cubiertos', async () => {
    renderApp('/planificador/plan', 'planificador@demo.test');
    const first = plan[0]!;
    expect(await screen.findByText(first.nombre_zona, undefined, { timeout: 5000 })).toBeInTheDocument();
    const link = screen.getByRole('link', { name: `Ver la zona ${first.id_zona} en el mapa` });
    expect(link).toHaveAttribute('href', expect.stringContaining(`zona=${first.id_zona}`));
    const user = userEvent.setup();
    await user.click(screen.getAllByRole('button', { name: /expandir fila/i })[0]!);
    expect(await screen.findByText(`Inmuebles cubiertos en ${first.id_zona}`)).toBeInTheDocument();
    const mapLink = (await screen.findAllByRole('link', { name: /Ver INM-\d+ en el mapa/ }))[0]!;
    expect(mapLink).toHaveAttribute('href', expect.stringMatching(/sel=INM-\d+/));
  });
});

describe('P-02 comunicaciones y alertas simuladas', () => {
  it('lista las alertas por lluvia calculadas y permite crear, previsualizar y aprobar una notificación simulada', async () => {
    renderApp('/planificador/comunicaciones', 'planificador@demo.test');
    expect(await screen.findByText(/Modo de prueba/, undefined, { timeout: 5000 })).toBeInTheDocument();
    expect((await screen.findAllByRole('button', { name: 'Preparar alerta' })).length).toBeGreaterThan(0);
    const user = userEvent.setup();
    await user.click(screen.getAllByRole('button', { name: 'Preparar alerta' })[0]!);
    await user.click(await screen.findByRole('button', { name: /Crear borrador/ }));
    const preview = await screen.findByLabelText('Vista previa del mensaje');
    expect(preview).toHaveTextContent('PRUEBA');
    const zona = alertas[0]!.id_zona as keyof typeof comunicaciones;
    const e = comunicaciones[zona];
    expect(
      screen.getByText(
        (_, el) =>
          el?.classList.contains('ant-typography') === true &&
          el.textContent?.includes(`${e.hogaresElegibles} de ${e.hogaresTotal}`) === true,
      ),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Continuar a la aprobación/ }));
    await user.click(await screen.findByRole('button', { name: /Aprobar y enviar/ }));
    expect(await screen.findByText(/Envío simulado registrado/)).toBeInTheDocument();
  });
  it('el admin ve la sección pero no puede crear, y el servidor responde 403 al intento', async () => {
    renderApp('/planificador/comunicaciones', 'admin@demo.test');
    await screen.findByText(/Modo de prueba/, undefined, { timeout: 5000 });
    expect(screen.queryByRole('button', { name: 'Nueva notificación' })).toBeNull();
    const res = await fetch(`${window.location.origin}/api/notificaciones`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ id_zona: 'ZI-01', canal: 'sms', tipo: 'alerta_zona' }),
    });
    expect(res.status).toBe(403);
  });
});

describe('P-03 ficha de familia', () => {
  it('muestra nivel con etiqueta, qué hacer y consentimiento; es imprimible', async () => {
    renderApp('/familia', 'familia@demo.test');
    const sheet = await screen.findByRole('article', { name: 'Ficha para la familia' }, { timeout: 5000 });
    for (const t of familia.queHacer) expect(within(sheet).getByText(t)).toBeInTheDocument();
    expect(within(sheet).getByRole('button', { name: /Imprimir ficha/ })).toBeInTheDocument();
    expect(sheet).not.toHaveTextContent(/puntaje/i);
    const user = userEvent.setup();
    const sw = within(sheet).getByRole('switch', { name: 'Aceptar mensajes de aviso por SMS' });
    expect(sw).toBeChecked();
    await user.click(sw);
    await user.click(await screen.findByRole('button', { name: 'Confirmar' }));
    await waitFor(() =>
      expect(within(sheet).getByRole('switch', { name: 'Aceptar mensajes de aviso por SMS' })).not.toBeChecked(),
    );
  });
  it('un planificador no accede a la ficha de familia', async () => {
    renderApp('/familia', 'planificador@demo.test');
    expect(await screen.findByText('Sin permiso')).toBeInTheDocument();
  });
});
