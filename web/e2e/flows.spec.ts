import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

async function login(page: Page, email: string) {
  await page.goto('/login');
  await page.getByLabel('Correo electrónico').fill(email);
  await page.getByLabel('Contraseña').fill('demo-password');
  await page.getByRole('button', { name: 'Ingresar' }).click();
}

test('consulta pública: territorio agregado sin sesión y sin violaciones graves de accesibilidad', async ({
  page,
}) => {
  await page.goto('/publico');
  await expect(page.getByRole('heading', { name: 'Riesgo por zona' })).toBeVisible();
  await expect(page.getByRole('region', { name: /Mapa de riesgo agregado/ })).toBeVisible();
  await page.getByRole('row', { name: /ZI-01/ }).click();
  await expect(page.getByText('Recomendaciones generales')).toBeVisible();
  const res = await new AxeBuilder({ page }).disableRules(['color-contrast']).analyze();
  expect(res.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious')).toEqual([]);
});

test('planificador: visualizar territorio, filtrar, seleccionar inmueble y ver la explicación del riesgo', async ({
  page,
}) => {
  await login(page, 'planificador@demo.test');
  await expect(page).toHaveURL(/planificador\/territorio/);
  await expect(page.getByRole('region', { name: /Mapa de riesgo por inmueble/ })).toBeVisible();
  await expect(page.locator('canvas.maplibregl-canvas')).toBeVisible();
  await page.goto('/planificador/territorio?nivel=critico');
  const firstOpen = page.getByRole('button', { name: /Abrir ficha de INM-/ }).first();
  await firstOpen.click();
  const drawer = page.getByRole('dialog');
  await expect(drawer.getByText('Componentes del riesgo')).toBeVisible();
  await expect(drawer.getByText('Qué más subió el puntaje')).toBeVisible();
  await drawer.getByRole('button', { name: /Reubicación/ }).click();
  await expect(drawer.getByText('Escenario simulado')).toBeVisible();
});

test('planificador: plan de prevención, simulación y meta de reducción', async ({ page }) => {
  await login(page, 'planificador@demo.test');
  await page.goto('/planificador/plan');
  await expect(page.getByRole('heading', { name: /Plan de prevención/ })).toBeVisible();
  await page.goto('/planificador/simulacion');
  await page.getByRole('button', { name: 'Simular intervención' }).click();
  const result = page.getByTestId('sim-result');
  await expect(result).toContainText('Escenario proyectado');
  await expect(result.getByText('Críticos que bajan de nivel')).toBeVisible();
  await expect(result.getByText('Supuestos declarados')).toBeVisible();
});

test('restricciones por rol: campo no ve administración ni simulación', async ({ page }) => {
  await login(page, 'campo@demo.test');
  await expect(page).toHaveURL(/\/campo/);
  await expect(page.getByRole('heading', { name: 'Visitas pendientes' })).toBeVisible();
  await page.goto('/admin');
  await expect(page.getByText('Sin permiso')).toBeVisible();
  await page.goto('/planificador/simulacion');
  await expect(page.getByText('Sin permiso')).toBeVisible();
});

test('admin: calidad de datos y publicación con confirmación (modo simulación)', async ({ page }) => {
  await login(page, 'admin@demo.test');
  await expect(page.getByRole('heading', { name: /Calidad de datos/ })).toBeVisible();
  await page.getByRole('button', { name: 'Revisar y publicar' }).click();
  await expect(page.getByText('¿Desea reemplazar los datos existentes?')).toBeVisible();
});
