import { expect, test, type BrowserContext } from '@playwright/test';
import path from 'node:path';

// TEMPORAL (DA2-01): captura del selector en sus cuatro viewports.
const EVIDENCE_DIR = path.resolve(process.cwd(), '../../specs/dashboard-admin-002/evidence/da2-01');

const administrator = {
  id: '1',
  name: 'Ana Referencia',
  role: 'ADMINISTRADOR',
  accountType: 'STAFF',
  mustChangePin: false,
};

async function mock(context: BrowserContext): Promise<void> {
  await context.route('**/api/v1/**', async (route) => {
    const request = route.request();
    const pathname = new URL(request.url()).pathname;
    const json = (data: unknown, status = 200) =>
      route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(data) });
    if (pathname === '/api/v1/auth/me') return json({ data: administrator });
    if (pathname === '/api/v1/auth/csrf') return json({ data: { csrfToken: 'da2-01' } });
    if (request.method() !== 'GET') return json({ code: 'NOT_FOUND' }, 404);
    if (pathname === '/api/v1/admin/cash-sessions') {
      return json({
        data: [],
        summary: {
          sessionCount: '0',
          closedCount: '0',
          openCount: '0',
          shortageCents: '0',
          surplusCents: '0',
          differenceCount: '0',
        },
        page: { limit: 20, nextCursor: null },
      });
    }
    if (pathname === '/api/v1/cash-sessions/current') return json({ data: null });
    return json({ code: 'NOT_FOUND' }, 404);
  });
}

for (const viewport of [
  { width: 1440, height: 900 },
  { width: 1280, height: 800 },
  { width: 768, height: 1024 },
  { width: 390, height: 844 },
]) {
  test(`DA2-01 selector ${viewport.width}x${viewport.height}`, async ({ page, context }) => {
    await page.setViewportSize(viewport);
    await mock(context);
    await page.goto('/terminal/administracion/caja?vista=turno');
    await expect(page.getByRole('navigation', { name: 'Secciones de caja' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Caja del turno' })).toBeVisible();
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.addStyleTag({
      content:
        '*,*::before,*::after{animation-duration:0s!important;transition-duration:0s!important;caret-color:transparent!important}',
    });
    await page.screenshot({
      path: path.join(EVIDENCE_DIR, `selector-${viewport.width}x${viewport.height}.png`),
      fullPage: true,
      animations: 'disabled',
    });
  });
}
