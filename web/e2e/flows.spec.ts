import AxeBuilder from '@axe-core/playwright';
import type { BrowserContext, Page } from '@playwright/test';
import { expect, LIVE, test } from './replay';

const PASSWORD = process.env.E2E_PASSWORD ?? 'demo-password-2026';

type Cookies = Awaited<ReturnType<BrowserContext['cookies']>>;
/** Live API rate-limits sign-in (5/min per IP): sign in once per role and reuse the session cookie. */
const liveSessions = new Map<string, Cookies>();

async function login(page: Page, role: 'admin' | 'planner' | 'field' | 'family') {
  const cached = LIVE ? liveSessions.get(role) : undefined;
  if (cached) {
    await page.context().addCookies(cached);
    await page.goto('/');
    return;
  }
  await page.goto('/login');
  await page.getByLabel('Correo electrónico').fill(`${role}@demo.test`);
  await page.getByLabel('Contraseña').fill(PASSWORD);
  await page.getByRole('button', { name: 'Ingresar' }).click();
  await expect(page).not.toHaveURL(/\/login/);
  if (LIVE) liveSessions.set(role, await page.context().cookies());
}

const seriousViolations = async (page: Page) => {
  const res = await new AxeBuilder({ page }).analyze();
  return res.violations
    .filter((v) => v.impact === 'critical' || v.impact === 'serious')
    .map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
};

test('public view: aggregates without session, no property ids, accessible', async ({ page }) => {
  await page.goto('/public');
  await expect(page.getByRole('heading', { name: 'Riesgo por zona' })).toBeVisible();
  await expect(page.getByRole('region', { name: /Mapa de riesgo agregado/ })).toBeVisible();
  await page.getByRole('button', { name: /Ladera Alto Bonito/ }).click();
  await expect(page.getByText('Recomendaciones generales').first()).toBeVisible();
  await expect(page.locator('body')).not.toContainText(/INM-\d+|HOG-\d+/);
  expect(await seriousViolations(page)).toEqual([]);
});

test('planner: territory with the 910 engine results, property sheet and what-if', async ({ page }) => {
  test.setTimeout(60_000);
  await login(page, 'planner');
  await expect(page).toHaveURL(/planner\/territory/);
  await expect(page.getByText(/910\s+de\s+910 inmuebles/)).toBeVisible();
  await expect(page.locator('canvas.maplibregl-canvas')).toBeVisible({ timeout: 20_000 });
  await page.goto('/planner/territory?level=critical');
  await expect(page.getByText(new RegExp(`${LIVE ? 89 : 66}\\s+de\\s+910 inmuebles`))).toBeVisible();
  await page
    .getByRole('button', { name: LIVE ? /^Abrir ficha de INM-/ : 'Abrir ficha de INM-00473' })
    .first()
    .click();
  const sheet = page.getByRole('dialog', { name: /Ficha del inmueble INM-/ });
  await expect(sheet.getByText('Componentes del riesgo')).toBeVisible();
  await expect(sheet.getByText('Qué explica el puntaje')).toBeVisible();
  await sheet.getByRole('button', { name: /Reubicación/ }).click();
  await expect(sheet.getByTestId('property-sim-result')).toContainText('Escenario simulado');
});

test('planner: plan by zone and plan simulation computed by the engine', async ({ page }) => {
  await login(page, 'planner');
  await page.goto('/planner/plan');
  await expect(page.getByRole('heading', { name: 'Plan de prevención por zona' })).toBeVisible();
  await page
    .getByRole('button', { name: /ver plan de la zona/i })
    .first()
    .click();
  await expect(page.getByRole('table', { name: 'Comparación de mitigar y reubicar' })).toBeVisible();
  await page.goto('/planner/simulation');
  await page.getByRole('button', { name: /calcular/i }).click();
  const result = page.getByTestId('sim-result');
  await expect(result).toContainText('Proyección');
  await expect(result.getByText('Críticos que bajan de nivel')).toBeVisible();
  await expect(result.getByRole('region', { name: 'Resultado de la simulación' })).toContainText(
    LIVE ? '89 → 0 críticos' : '66 → 4 críticos',
  );
  await result.getByText('Lado a lado', { exact: true }).click();
  const before = result.getByRole('region', { name: 'Mapa del riesgo antes de intervenir' });
  const after = result.getByRole('region', { name: 'Mapa del escenario simulado' });
  const beforeScale = before.locator('.maplibregl-ctrl-scale');
  const afterScale = after.locator('.maplibregl-ctrl-scale');
  await expect(beforeScale).not.toHaveText('');
  await expect(afterScale).toHaveText(await beforeScale.innerText());
  const originalScale = await beforeScale.innerText();
  await before.getByRole('button', { name: 'Acercar el mapa' }).click();
  await expect(beforeScale).not.toHaveText(originalScale);
  await expect
    .poll(async () => (await beforeScale.innerText()) === (await afterScale.innerText()))
    .toBe(true);
});

test('indicators: reduction target visible without simulating', async ({ page }) => {
  await login(page, 'planner');
  await page.goto('/planner/indicators');
  const target = page.getByRole('region', { name: 'Meta de reducción' });
  await expect(target.getByText('Críticos que bajan de nivel')).toBeVisible();
  await expect(target).toContainText('Proyección');
});

test('communications: rain alert → draft PRUEBA → approval → simulated send', async ({ page }) => {
  await login(page, 'planner');
  await page.goto('/planner/communications');
  await page.getByRole('button', { name: 'Preparar alerta' }).first().click();
  await page.getByRole('button', { name: 'Crear borrador' }).click();
  await expect(page.getByLabel('Vista previa del mensaje')).toContainText('PRUEBA');
  await page.getByRole('button', { name: /Aprobar y enviar/ }).click();
  await expect(page.getByText(/Envío simulado registrado/)).toBeVisible();
});

test('family: registers a mobile number with a one-time code', async ({ page }) => {
  test.skip(LIVE, 'The live API only shows the demo code in simulation mode');
  await login(page, 'family');
  await page.getByLabel('Número de celular').fill('300 123 4567');
  await page.getByRole('button', { name: 'Enviarme el código' }).click();
  await expect(page.getByText(/Modo de demostración: no se envió ningún mensaje/)).toBeVisible();
  await page.getByLabel('Código de 6 números').fill('123456');
  await page.getByRole('button', { name: 'Confirmar mi número' }).click();
  await expect(page.getByText('+57 *** *** 4567')).toBeVisible();
  await expect(page.getByText('Confirmado')).toBeVisible();
  await expect(page.locator('main')).not.toContainText('3001234567');
  expect(await seriousViolations(page)).toEqual([]);
});

test('role restrictions: field sees neither administration nor family', async ({ page }) => {
  await login(page, 'field');
  await expect(page).toHaveURL(/\/field/);
  await expect(page.getByRole('heading', { name: 'Visitas de campo' })).toBeVisible();
  await page.goto('/admin');
  await expect(page.getByText('Sin permiso')).toBeVisible();
  await page.goto('/family');
  await expect(page.getByText('Sin permiso')).toBeVisible();
});

test('admin: data quality report of the published edition', async ({ page }) => {
  await login(page, 'admin');
  await expect(page.getByRole('heading', { name: 'Estado de los datos' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Qué se corrigió en los datos' })).toContainText('repetidas');
});

test('family: level and what to do, printable, no technical data', async ({ page }) => {
  await login(page, 'family');
  await expect(page.getByRole('heading', { name: 'Su vivienda', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Qué hacer' })).toBeVisible();
  await expect(page.locator('main')).not.toContainText(/puntaje/i);
  expect(await seriousViolations(page)).toEqual([]);
  await page.emulateMedia({ media: 'print' });
  await expect(page.getByRole('button', { name: 'Imprimir esta página' })).toBeHidden();
});
