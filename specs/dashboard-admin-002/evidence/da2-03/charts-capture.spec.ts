import { expect, test, type BrowserContext } from '@playwright/test';
import path from 'node:path';

// TEMPORAL (DA2-03): captura del harness de primitivas. Se retira del producto
// al cerrar la evidencia; la ruta solo existe durante esta ejecución.
const EVIDENCE_DIR = path.resolve(process.cwd(), '../../specs/dashboard-admin-002/evidence/da2-03');

const administrator = {
  id: '1',
  name: 'Ana Referencia',
  role: 'ADMINISTRADOR',
  accountType: 'STAFF',
  mustChangePin: false,
};

async function mock(context: BrowserContext): Promise<void> {
  await context.route('**/api/v1/**', async (route) => {
    const pathname = new URL(route.request().url()).pathname;
    const json = (data: unknown) => route.fulfill({ contentType: 'application/json', body: JSON.stringify(data) });
    if (pathname === '/api/v1/auth/me') return json({ data: administrator });
    if (pathname === '/api/v1/auth/csrf') return json({ data: { csrfToken: 'da2-03' } });
    return json({ code: 'NOT_FOUND' });
  });
}

for (const viewport of [
  { width: 1440, height: 900 },
  { width: 768, height: 1024 },
  { width: 390, height: 844 },
]) {
  test(`DA2-03 charts ${viewport.width}x${viewport.height}`, async ({ page, context }) => {
    await page.setViewportSize(viewport);
    await mock(context);
    await page.goto('/terminal/administracion/__graficas');
    await expect(page.getByRole('heading', { name: 'Gráficas administrativas' })).toBeVisible();
    await expect(page.getByRole('figure')).toHaveCount(6);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.addStyleTag({
      content:
        '*,*::before,*::after{animation-duration:0s!important;transition-duration:0s!important;caret-color:transparent!important}',
    });
    await page.screenshot({
      path: path.join(EVIDENCE_DIR, `charts-${viewport.width}x${viewport.height}.png`),
      fullPage: true,
      animations: 'disabled',
    });
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });
}

test('DA2-03 estado vacío y datos exactos', async ({ page, context }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await mock(context);
  await page.goto('/terminal/administracion/__graficas');
  await page.getByRole('button', { name: 'Ver estado vacío' }).click();
  await expect(page.getByRole('status').first()).toBeVisible();
  await expect(page.getByText('Ver datos').first()).toBeVisible();
  await page.screenshot({
    path: path.join(EVIDENCE_DIR, 'charts-vacio-1440x900.png'),
    fullPage: true,
    animations: 'disabled',
  });
});
