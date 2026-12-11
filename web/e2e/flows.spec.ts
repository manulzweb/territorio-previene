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
  await expect(page.getByRole('region', { name: /Mapa de riesgo agregado/ })).toBeVisible({
    timeout: 20_000,
  });
  await page.getByRole('button', { name: /Ladera Alto Bonito/ }).click();
  await expect(page.getByText('Recomendaciones generales').first()).toBeVisible();
  await expect(page.locator('body')).not.toContainText(/INM-\d+|HOG-\d+/);
  expect(await seriousViolations(page)).toEqual([]);
});

test('planner: territory with the 910 engine results, property sheet and what-if', async ({ page }) => {
  test.setTimeout(60_000);
  await login(page, 'planner');
  await expect(page).toHaveURL(/planner\/summary/);
  await expect(page.getByRole('heading', { name: 'Resumen del territorio' })).toBeVisible();
  await expect(page.getByText('viviendas analizadas')).toContainText('910');
  const priorities = page.getByRole('region', { name: 'Dónde actuar primero' });
  await expect(priorities.getByRole('link')).toHaveCount(5);
  await page.screenshot({ path: test.info().outputPath('summary-desktop.png') });
  const desktop = page.viewportSize()!;
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole('button', { name: 'Abrir navegación' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Ver el plan' })).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('summary-mobile.png'), fullPage: true });
  await page.setViewportSize(desktop);
  await priorities.getByRole('link').first().click();
  await expect(page).toHaveURL(/planner\/territory\?zoneId=/);
  await page.goto('/planner/territory');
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
  test.setTimeout(60_000);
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
  await expect(beforeScale).toHaveText(/\d/, { timeout: 20_000 });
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

test('family: opts in to browser alerts on this phone, sends a test and turns them off', async ({ page }) => {
  test.skip(LIVE, 'Needs the server in simulation mode (no VAPID keys) so no real push service is contacted');
  // Counts permission prompts (headless browsers start with the permission already "denied", so the state is no signal).
  await page.addInitScript(
    'window.__permissionAsks = 0; if (window.Notification) { const ask = Notification.requestPermission.bind(Notification); Notification.requestPermission = (...args) => { window.__permissionAsks++; return ask(...args); }; }',
  );
  await login(page, 'family');
  const toggle = page.getByRole('switch', { name: /Avisos en este celular/ });
  await expect(toggle).not.toBeChecked();
  // The page never asks the browser for notification permission on its own.
  expect(await page.evaluate('window.__permissionAsks')).toBe(0);
  await toggle.click();
  await expect(toggle).toBeChecked();
  await expect(page.getByText(/Le avisaremos en este celular/)).toBeVisible();
  await page.getByRole('button', { name: 'Enviar aviso de prueba' }).click();
  await expect(page.getByLabel('Vista del aviso de prueba')).toContainText('PrevIA · Aviso de prueba');
  expect(await seriousViolations(page)).toEqual([]);
  await toggle.click();
  await expect(toggle).not.toBeChecked();
  await expect(page.getByText(/Ya no le enviaremos avisos/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Enviar aviso de prueba' })).toHaveCount(0);
});

test('family page is installable: manifest, icons and service worker are served', async ({
  page,
  request,
}) => {
  await page.goto('/login');
  const manifest = await request.get('/manifest.webmanifest');
  expect(manifest.ok()).toBe(true);
  const json = (await manifest.json()) as { start_url: string; display: string; icons: { src: string }[] };
  expect(json).toMatchObject({ start_url: '/family', display: 'standalone' });
  for (const icon of json.icons) expect((await request.get(icon.src)).ok()).toBe(true);
  const worker = await request.get('/sw.js');
  expect(worker.ok()).toBe(true);
  expect(await worker.text()).toContain("addEventListener('push'");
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
  await expect(page.getByRole('heading', { name: 'Resumen del territorio' })).toBeVisible();
  await page.getByRole('link', { name: 'Estado de los datos' }).click();
  await expect(page.getByRole('heading', { name: 'Estado de los datos' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Qué se corrigió en los datos' })).toContainText('repetidas');
});

test('admin: compares a zone cost with the available budget', async ({ page }) => {
  await login(page, 'admin');
  await page.getByRole('link', { name: 'Ver el plan' }).click();
  const scenario = page.getByRole('region', { name: 'Comparar zonas con un presupuesto' });
  await scenario.getByRole('spinbutton', { name: 'Presupuesto disponible (COP)' }).fill('1');
  await scenario.getByRole('checkbox').first().check();
  await expect(scenario).toContainText('El costo conocido supera el presupuesto');
  await expect(scenario).toContainText('viviendas saldrían de riesgo crítico');
  await scenario.getByRole('checkbox').first().uncheck();
  await expect(scenario).toContainText('Seleccione al menos una zona');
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

const INVITATION_LINK = '/family/invitation#invitation=0198a1b2-c3d4-7e5f-8a6b-7c8d9e0f1a2b';

test.describe('QR codes and invitations', () => {
  test.skip(
    LIVE,
    'invitation flow is checked against the replayed API and the disposable-database API tests',
  );

  test('planner: generate a family QR, print the card, batch and revoke', async ({ page }) => {
    // The print dialog is not scriptable: record the call and finish the job.
    await page.addInitScript(
      "window.printed = 0; window.print = () => { window.printed += 1; window.dispatchEvent(new Event('afterprint')); };",
    );
    await login(page, 'planner');
    await page.goto('/planner/invitations');
    await expect(page.getByRole('heading', { name: 'Códigos QR e invitaciones' })).toBeVisible();
    const summary = page.getByRole('list', { name: 'Resumen de invitaciones' });
    await expect(summary).toContainText('Usada');
    await page.getByRole('button', { name: 'Generar QR del hogar HOG-00001' }).click();
    const dialog = page.getByRole('dialog', { name: 'Invitación familiar generada' });
    await expect(dialog.getByText(/se muestra una sola vez/)).toBeVisible();
    await expect(
      dialog.getByRole('img', { name: /Código QR de la invitación del hogar HOG-00001/ }),
    ).toBeVisible();
    await dialog.getByRole('button', { name: 'Imprimir tarjeta' }).click();
    await expect.poll(() => page.evaluate('window.printed')).toBe(1);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('row', { name: /HOG-00001/ })).toContainText('Vigente');
    await page.getByRole('button', { name: 'Revocar invitación del hogar HOG-00001' }).click();
    await page.getByRole('button', { name: 'Revocar', exact: true }).last().click();
    await expect(page.getByRole('row', { name: /HOG-00001/ })).toContainText('Revocada');
    // Batch of the pending households.
    await page.getByRole('button', { name: 'Marcar los pendientes' }).click();
    await page.getByRole('button', { name: 'Generar e imprimir tarjetas' }).click();
    await expect(page.getByRole('region', { name: 'Tarjetas generadas' })).toBeVisible();
    await expect(page.getByRole('article', { name: /Tarjeta de invitación HOG-00003/ })).toBeVisible();
    expect(await seriousViolations(page)).toEqual([]);
  });

  test('admin sees invitation states but cannot issue codes', async ({ page }) => {
    await login(page, 'admin');
    await page.goto('/planner/invitations');
    await expect(page.getByText(/Planeación genera los códigos/)).toBeVisible();
    await expect(page.getByRole('button', { name: /Generar QR del hogar/ })).toHaveCount(0);
  });

  test('family: scanning the QR validates the link, strips the token and requires consent', async ({
    page,
  }) => {
    await page.goto(INVITATION_LINK);
    await expect(page.getByText(/Invitación válida para el barrio Villa Paraíso/)).toBeVisible();
    expect(page.url()).not.toContain('invitation=');
    await page.getByLabel('Su nombre (opcional)').fill('Familia Prueba');
    await page.getByLabel('Correo electrónico').fill('family@demo.test');
    await page.getByLabel(/Contraseña/).fill(PASSWORD);
    const submit = page.getByRole('button', { name: 'Crear cuenta' });
    await expect(submit).toBeDisabled();
    await page.getByRole('checkbox', { name: /Ley\s+1581/ }).check();
    expect(await seriousViolations(page)).toEqual([]);
    await submit.click();
    await expect(page.getByRole('heading', { name: 'Su vivienda', exact: true })).toBeVisible();
  });

  test('family: an expired or unknown QR explains what to do', async ({ page }) => {
    await page.goto('/family/invitation#invitation=0198a1b2-c3d4-7e5f-8a6b-000000000000');
    await expect(page.getByText('Este código ya no funciona')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Crear cuenta' })).toHaveCount(0);
  });

  test('field: manual code fallback opens the property visit', async ({ page }) => {
    await login(page, 'field');
    await page.goto('/field/scan');
    await expect(page.getByRole('heading', { name: 'Escanear inmueble' })).toBeVisible();
    await page.getByRole('textbox', { name: 'Código del inmueble' }).fill('https://example.com/otra-cosa');
    await page.getByRole('button', { name: 'Abrir visita' }).click();
    await expect(page.getByRole('alert')).toContainText('no corresponde a un inmueble');
    await page.getByRole('textbox', { name: 'Código del inmueble' }).fill('inm-00473');
    await page.getByRole('button', { name: 'Abrir visita' }).click();
    await expect(page).toHaveURL(/\/field\?property=INM-00473/);
    expect(await seriousViolations(page)).toEqual([]);
  });

  test('public: the QR of a zone report opens that zone', async ({ page }) => {
    await page.goto('/public?zone=ZD-01');
    await expect(page.getByText('Recomendaciones generales').first()).toBeVisible();
  });
});
