import { expect, test, type BrowserContext } from '@playwright/test';
import path from 'node:path';

// TEMPORAL (DA2-08): captura de las secciones de Caja.
const EVIDENCE_DIR = path.resolve(process.cwd(), '../../specs/dashboard-admin-002/evidence/da2-08');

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
    const json = (data: unknown) =>
      route.fulfill({ contentType: 'application/json', body: JSON.stringify(data) });
    if (pathname === '/api/v1/auth/me') return json({ data: administrator });
    if (pathname === '/api/v1/auth/csrf') return json({ data: { csrfToken: 'da2-08' } });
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
    return json({ code: 'NOT_FOUND' });
  });
}

for (const viewport of [
  { width: 1440, height: 900 },
  { width: 390, height: 844 },
]) {
  for (const [name, path_] of [
    ['historial', '/terminal/administracion/caja'],
    ['turno', '/terminal/administracion/caja?vista=turno'],
  ] as const) {
    test(`DA2-08 ${name} ${viewport.width}x${viewport.height}`, async ({ page, context }) => {
      await page.setViewportSize(viewport);
      await mock(context);
      await page.goto(path_);
      await expect(
        page.getByRole('heading', { name: name === 'turno' ? 'Caja del turno' : 'Historial de caja' }),
      ).toBeVisible();
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
      await page.addStyleTag({
        content:
          '*,*::before,*::after{animation-duration:0s!important;transition-duration:0s!important;caret-color:transparent!important}.skip-link{visibility:hidden!important}',
      });
      await page.screenshot({
        path: path.join(EVIDENCE_DIR, `${name}-${viewport.width}x${viewport.height}.png`),
        fullPage: true,
        animations: 'disabled',
      });
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow).toBeLessThanOrEqual(0);
    });
  }
}
