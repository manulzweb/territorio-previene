import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expect, test } from './replay';

const PASSWORD = process.env.E2E_PASSWORD ?? 'demo-password-2026';

async function loginAsPlanner(page: Page) {
  await page.goto('/login');
  await page.getByLabel('Correo electrónico').fill('planner@demo.test');
  await page.getByLabel('Contraseña').fill(PASSWORD);
  await page.getByRole('button', { name: 'Ingresar' }).click();
  await expect(page).toHaveURL(/planner\/summary/);
  await page.getByRole('link', { name: 'Abrir mapa' }).click();
  await expect(page.getByText(/910\s+de\s+910 inmuebles/)).toBeVisible();
}

test('3D territory map: Babylon columns, plan scenario, tour and flat-map fallback', async ({ page }) => {
  test.setTimeout(90_000);
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await loginAsPlanner(page);

  // Desktop with WebGL2 starts in 3D.
  const view = page.getByRole('radiogroup', { name: 'Tipo de mapa' });
  await expect(view.getByText('Vista 3D')).toBeVisible();
  await expect(page.locator('canvas.maplibregl-canvas')).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText('Cómo leer el mapa')).toBeVisible();

  // Planner can compare today's risk with the plan projection (66 critical -> 4 with the official sample).
  await page.getByText('Con el plan', { exact: true }).click();
  await expect(page.getByText(/Críticos\s*66\s*→\s*4/)).toBeVisible({ timeout: 15_000 });
  await page.getByText('Hoy', { exact: true }).click();

  // Guided tour toggles and announces the first stop for assistive technology.
  await page.getByRole('button', { name: /Recorrido/ }).click();
  await expect(page.getByRole('button', { name: /Detener/ })).toBeVisible();
  await expect(page.getByText(/Recorrido 1 de/)).toBeAttached();
  await page.getByRole('button', { name: /Detener/ }).click();
  await page.mouse.move(5, 5);
  await page.waitForTimeout(600);

  expect(
    (await new AxeBuilder({ page }).exclude('aside[aria-label="Ranking de riesgo"]').analyze()).violations
      .filter((v) => v.impact === 'critical' || v.impact === 'serious')
      .map(
        (v) =>
          v.id +
          ': ' +
          v.nodes
            .map((n) => n.html.slice(0, 120))
            .slice(0, 3)
            .join(' | '),
      ),
  ).toEqual([]);

  // Both base map providers are blocked in replay: the app must say so instead of showing a silent blank map.
  await expect(page.getByText('No se pudo cargar el mapa de fondo.')).toBeVisible({ timeout: 20_000 });

  // Flat map stays available and keeps the same data.
  await view.getByText('Mapa plano').click();
  await expect(page.getByText(/910\s+de\s+910 inmuebles/)).toBeVisible();
  expect(pageErrors).toEqual([]);
});
