import { expect, test, type BrowserContext } from '@playwright/test';
import path from 'node:path';
import { salesSeriesForUrl } from '../src/test/seriesFixture';

// TEMPORAL (DA2-05): captura de la sección Analítica de Ventas.
const EVIDENCE_DIR = path.resolve(process.cwd(), '../../specs/dashboard-admin-002/evidence/da2-05');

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
    const json = (data: unknown) =>
      route.fulfill({ contentType: 'application/json', body: JSON.stringify(data) });
    if (pathname === '/api/v1/auth/me') return json({ data: administrator });
    if (pathname === '/api/v1/auth/csrf') return json({ data: { csrfToken: 'da2-05' } });
    if (pathname === '/api/v1/admin/dashboard/sales-series') {
      return json({
        data: salesSeriesForUrl(request.url(), (index) =>
          index === 0
            ? { totalCents: '12000', ticketCount: '3', unitsSold: '5' }
            : index === 4
              ? { totalCents: '48000', ticketCount: '6', unitsSold: '9' }
              : index === 5
                ? { totalCents: '39000', ticketCount: '4', unitsSold: '7' }
                : { totalCents: '6000', ticketCount: '1', unitsSold: '2' },
        ),
      });
    }
    return json({ code: 'NOT_FOUND' });
  });
}

for (const viewport of [
  { width: 1440, height: 900 },
  { width: 768, height: 1024 },
  { width: 390, height: 844 },
]) {
  test(`DA2-05 analitica ${viewport.width}x${viewport.height}`, async ({ page, context }) => {
    await page.setViewportSize(viewport);
    await mock(context);
    await page.goto('/terminal/administracion/ventas?vista=analitica');
    await expect(page.getByRole('figure')).toBeVisible();
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.addStyleTag({
      content:
        '*,*::before,*::after{animation-duration:0s!important;transition-duration:0s!important;caret-color:transparent!important}',
    });
    await page.screenshot({
      path: path.join(EVIDENCE_DIR, `analitica-${viewport.width}x${viewport.height}.png`),
      fullPage: true,
      animations: 'disabled',
    });
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });
}
