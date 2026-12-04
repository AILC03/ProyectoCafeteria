import { expect, test, type BrowserContext } from '@playwright/test';
import path from 'node:path';

// TEMPORAL (DA2-04): captura de la página administrativa de Ventas.
const EVIDENCE_DIR = path.resolve(process.cwd(), '../../specs/dashboard-admin-002/evidence/da2-04');

const administrator = {
  id: '1',
  name: 'Ana Referencia',
  role: 'ADMINISTRADOR',
  accountType: 'STAFF',
  mustChangePin: false,
};

const sale = (id: number, number: string, total: string, method: 'CASH' | 'STRIPE', soldAt: string) => ({
  id: String(id),
  saleNumber: number,
  orderId: String(id),
  paymentId: String(id),
  totalCents: total,
  soldAt,
  method,
});

const SALES = [
  sale(9, 'V000009', '4500', 'CASH', '2026-11-24T18:00:00.000Z'),
  sale(8, 'V000008', '8800', 'STRIPE', '2026-11-24T17:10:00.000Z'),
  sale(7, 'V000007', '12000', 'CASH', '2026-11-24T16:25:00.000Z'),
  sale(6, 'V000006', '3600', 'CASH', '2026-11-24T15:40:00.000Z'),
];

async function mock(context: BrowserContext): Promise<void> {
  await context.route('**/api/v1/**', async (route) => {
    const pathname = new URL(route.request().url()).pathname;
    const json = (data: unknown) => route.fulfill({ contentType: 'application/json', body: JSON.stringify(data) });
    if (pathname === '/api/v1/auth/me') return json({ data: administrator });
    if (pathname === '/api/v1/auth/csrf') return json({ data: { csrfToken: 'da2-04' } });
    if (pathname === '/api/v1/sales') return json({ data: SALES, page: { limit: 20, nextCursor: null } });
    return json({ code: 'NOT_FOUND' });
  });
}

for (const viewport of [
  { width: 1440, height: 900 },
  { width: 1280, height: 800 },
  { width: 768, height: 1024 },
  { width: 390, height: 844 },
]) {
  test(`DA2-04 ventas ${viewport.width}x${viewport.height}`, async ({ page, context }) => {
    await page.setViewportSize(viewport);
    await mock(context);
    await page.goto('/terminal/administracion/ventas');
    await expect(page.getByRole('table', { name: 'Ventas del periodo seleccionado' })).toBeVisible();
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.addStyleTag({
      content:
        '*,*::before,*::after{animation-duration:0s!important;transition-duration:0s!important;caret-color:transparent!important}',
    });
    await page.screenshot({
      path: path.join(EVIDENCE_DIR, `ventas-${viewport.width}x${viewport.height}.png`),
      fullPage: true,
      animations: 'disabled',
    });
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });
}
