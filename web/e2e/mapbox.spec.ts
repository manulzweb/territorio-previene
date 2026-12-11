import type { Page } from '@playwright/test';
import { expect, test } from './replay';

// Run against a build with a public-looking development token. All Mapbox requests are intercepted.
test.skip(process.env.E2E_MAPBOX !== '1', 'Requires a build with VITE_MAPBOX_ACCESS_TOKEN set');

async function openMap(page: Page, denyStyle = false) {
  await page.route('https://events.mapbox.com/**', (route) => route.abort());
  await page.route('https://api.mapbox.com/**', (route) => {
    if (!new URL(route.request().url()).pathname.startsWith('/styles/')) {
      return route.fulfill({ status: 204 });
    }
    return route.fulfill({
      status: denyStyle ? 403 : 200,
      json: {
        version: 8,
        sources: {},
        layers: [
          { id: 'background', type: 'background', paint: { 'background-color': '#f5efe3' } },
          { id: 'middle', type: 'slot' },
          { id: 'top', type: 'slot' },
        ],
      },
    });
  });
  await page.addInitScript(() => localStorage.setItem('prevenia.map.view', 'mapbox'));
  await page.goto('/login');
  await page.getByLabel('Correo electrónico').fill('planner@demo.test');
  await page.getByLabel('Contraseña').fill('demo-password-2026');
  await page.getByRole('button', { name: 'Ingresar' }).click();
  await page.getByRole('link', { name: 'Abrir mapa' }).click();
}

test('Mapbox renders the risk map with Arroyo mapcn controls and the property sheet', async ({ page }) => {
  test.setTimeout(60_000);
  await openMap(page);
  const map = page.getByRole('region', { name: 'Mapa 3D de riesgo por inmueble' });
  await expect(map.locator('canvas.mapboxgl-canvas')).toBeVisible({ timeout: 20_000 });
  await map.getByRole('button', { name: 'Acercar el mapa' }).click();
  await map.getByRole('button', { name: 'Mirar desde arriba' }).click();
  await expect(map.getByRole('button', { name: 'Inclinar el mapa' })).toBeVisible();
  await page
    .getByRole('button', { name: /Abrir ficha de INM-/ })
    .first()
    .click();
  await expect(page.getByRole('dialog', { name: /Ficha del inmueble/ })).toBeVisible();
});

test('Mapbox authorization failure preserves territory in the free 3D view', async ({ page }) => {
  test.setTimeout(60_000);
  await openMap(page, true);
  await expect(page.getByText('Mapbox no está disponible. Se muestra la vista 3D libre.')).toBeVisible({
    timeout: 20_000,
  });
  await expect(page.locator('canvas.maplibregl-canvas')).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText(/910\s+de\s+910 inmuebles/)).toBeVisible();
});
