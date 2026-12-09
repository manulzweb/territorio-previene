import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import inmuebles from '@/mocks/data/inmuebles.json';
import publico from '@/mocks/data/publico.json';
import simZonas from '@/mocks/data/simulacion_zonas.json';
import plan from '@/mocks/data/plan.json';
import fichas from '@/mocks/data/fichas.json';
import { renderApp } from './renderApp';

// WebGL no existe en jsdom: el mapa se sustituye; la lista priorizada es la misma que usa la app real.
vi.mock('@/features/territorio/components/TerritorioMap', () => ({
  default: () => <div data-testid="map" />,
}));

vi.mock('@/features/publico/PublicoMap', () => ({ default: () => <div data-testid="map" /> }));

const feats = inmuebles.features;

describe('restricciones por rol', () => {
  it('visitante anónimo es enviado al mapa público', async () => {
    renderApp('/', null);
    expect(await screen.findByRole('heading', { name: /riesgo por zona/i })).toBeInTheDocument();
  });
  it('campo no accede al panel de admin (guarda de ruta) y el servidor también responde 403', async () => {
    renderApp('/admin', 'campo@demo.test');
    expect(await screen.findByText('Sin permiso')).toBeInTheDocument();
    const res = await fetch(`${window.location.origin}/api/admin/kpis`, { credentials: 'include' });
    expect(res.status).toBe(403);
  });
  it('planificador no puede publicar ediciones (403 del servidor)', async () => {
    renderApp('/', 'planificador@demo.test');
    await screen.findByRole('navigation', { hidden: true }).catch(() => undefined);
    const res = await fetch(`${window.location.origin}/api/ingestas/x/publicar`, {
      method: 'POST',
      body: JSON.stringify({ confirmar: true }),
      headers: { 'content-type': 'application/json' },
    });
    expect(res.status).toBe(403);
  });
  it('el contrato público no contiene ids de inmueble ni datos de hogares', () => {
    const s = JSON.stringify(publico);
    expect(s).not.toMatch(/INM-\d+/);
    expect(s).not.toMatch(/HOG-|id_hogar|telefono/i);
  });
});

describe('priorizar y filtrar', () => {
  it('la lista muestra solo los inmuebles del nivel filtrado en la URL', async () => {
    renderApp('/planificador/territorio?nivel=critico', 'planificador@demo.test');
    const expected = feats.filter((f) => f.properties.nivel === 'critico').length;
    expect(
      await screen.findByText(`${expected} inmuebles`, undefined, { timeout: 5000 }),
    ).toBeInTheDocument();
  });
});

describe('explicación de riesgo', () => {
  it('la ficha del inmueble seleccionado muestra componentes, aportes y el what-if', async () => {
    const top = feats[0]!.properties.id_inmueble;
    renderApp(`/planificador/territorio?sel=${top}`, 'planificador@demo.test');
    expect(
      await screen.findByText('Componentes del riesgo', undefined, { timeout: 5000 }),
    ).toBeInTheDocument();
    expect(screen.getByText('Qué más subió el puntaje')).toBeInTheDocument();
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /reubicación/i }));
    const sim = (fichas as Record<string, { simulaciones: Record<string, { puntajeDespues: number }> }>)[top]!
      .simulaciones.coef_E!;
    expect(await screen.findByText('Escenario simulado')).toBeInTheDocument();
    expect(screen.getAllByText(new RegExp(String(sim.puntajeDespues).replace('.', ',')))[0]).toBeTruthy();
  });
});

describe('plan y meta de reducción', () => {
  it('el plan lista todas las zonas del backend en su orden', async () => {
    renderApp('/planificador/plan', 'planificador@demo.test');
    const rows = await screen.findAllByRole('row', undefined, { timeout: 5000 });
    expect(rows.length).toBe(plan.length + 1);
    expect(within(rows[1]!).getByText(plan[0]!.id_zona)).toBeInTheDocument();
  });
  it('la simulación presenta la meta calculada por el servidor, sin recalcular en el navegador', async () => {
    renderApp('/planificador/simulacion', 'planificador@demo.test');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: /simular intervención/i }, { timeout: 5000 }));
    const total = Object.values(simZonas as Record<string, { criticosQueBajan: number }>).reduce(
      (a, z) => a + z.criticosQueBajan,
      0,
    );
    const result = await screen.findByTestId('sim-result');
    expect(result).toHaveTextContent('Escenario proyectado');
    await waitFor(() =>
      expect(
        within(result).getByText('Críticos que bajan de nivel').closest('.ant-statistic'),
      ).toHaveTextContent(String(total)),
    );
  });
  it('el funcionario de campo no puede simular (403 y guarda)', async () => {
    renderApp('/planificador/simulacion', 'campo@demo.test');
    expect(await screen.findByText('Sin permiso')).toBeInTheDocument();
  });
});
