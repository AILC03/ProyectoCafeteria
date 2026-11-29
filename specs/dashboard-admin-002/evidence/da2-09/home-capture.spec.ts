import { expect, test, type BrowserContext } from '@playwright/test';
import path from 'node:path';
import { salesSeriesForUrl } from '../src/test/seriesFixture';
import { productRankingForUrl } from '../src/test/rankingFixture';
import { categoryParticipationForUrl } from '../src/test/categoryFixture';

// TEMPORAL (DA2-09): capturas del nuevo Inicio.
const EVIDENCE_DIR = path.resolve(process.cwd(), '../../specs/dashboard-admin-002/evidence/da2-09');

const administrator = {
  id: '1',
  name: 'Ana Referencia',
  role: 'ADMINISTRADOR',
  accountType: 'STAFF',
  mustChangePin: false,
};

function summaryFor(url: string) {
  const q = new URL(url).searchParams;
  const from = q.get('from')!;
  const to = q.get('to')!;
  const duration = Date.parse(to) - Date.parse(from);
  return {
    generatedAt: '2026-11-24T18:30:00.000Z',
    currency: 'MXN',
    period: {
      from,
      to,
      timeZone: 'America/Tijuana',
      previousFrom: new Date(Date.parse(from) - duration).toISOString(),
      previousTo: from,
    },
    totalCents: '88500',
    ticketCount: '11',
    averageTicketCents: '8045',
    unitsSold: '19',
    paymentMix: { cashCents: '83000', stripeCents: '5500' },
    comparison: {
      totalCents: { previous: '60000', change: '28500', changePercent: '47.50' },
      ticketCount: { previous: '8', change: '3', changePercent: '37.50' },
      averageTicketCents: { previous: '7500', change: '545', changePercent: '7.27' },
      unitsSold: { previous: '12', change: '7', changePercent: '58.33' },
    },
  };
}

async function mock(context: BrowserContext): Promise<void> {
  await context.route('**/api/v1/**', async (route) => {
    const request = route.request();
    const pathname = new URL(request.url()).pathname;
    const json = (data: unknown) =>
      route.fulfill({ contentType: 'application/json', body: JSON.stringify(data) });
    if (pathname === '/api/v1/auth/me') return json({ data: administrator });
    if (pathname === '/api/v1/auth/csrf') return json({ data: { csrfToken: 'da2-09' } });
    if (pathname === '/api/v1/admin/dashboard/summary') {
      return json({ data: summaryFor(request.url()) });
    }
    if (pathname === '/api/v1/admin/dashboard/sales-series') {
      return json({ data: salesSeriesForUrl(request.url()) });
    }
    if (pathname === '/api/v1/admin/dashboard/product-ranking') {
      return json({ data: productRankingForUrl(request.url()) });
    }
    if (pathname === '/api/v1/admin/dashboard/category-participation') {
      return json({ data: categoryParticipationForUrl(request.url()) });
    }
    return json({ code: 'NOT_FOUND' });
  });
}

for (const viewport of [
  { width: 1440, height: 900 },
  { width: 1280, height: 800 },
  { width: 768, height: 1024 },
  { width: 390, height: 844 },
]) {
  test(`DA2-09 inicio ${viewport.width}x${viewport.height}`, async ({ page, context }) => {
    await page.setViewportSize(viewport);
    await mock(context);
    await page.goto('/terminal/administracion');
    await expect(page.getByRole('heading', { name: 'Resumen del periodo' })).toBeVisible();
    await expect(page.getByText('Comportamiento de ventas').first()).toBeVisible();
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await page.addStyleTag({
      content:
        '*,*::before,*::after{animation-duration:0s!important;transition-duration:0s!important;caret-color:transparent!important}.skip-link{visibility:hidden!important}',
    });
    await page.screenshot({
      path: path.join(EVIDENCE_DIR, `inicio-${viewport.width}x${viewport.height}.png`),
      fullPage: true,
      animations: 'disabled',
    });
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });
}
