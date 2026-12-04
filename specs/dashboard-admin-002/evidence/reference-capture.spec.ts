import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import path from 'node:path';
import { categoryParticipationForUrl } from '../src/test/categoryFixture';
import { noMovementForUrl } from '../src/test/noMovementFixture';
import { productRankingForUrl, twelveMovementItems } from '../src/test/rankingFixture';
import { salesSeriesForUrl } from '../src/test/seriesFixture';

// TEMPORAL (DA2-00): captura de referencia del estado actual. No forma parte del producto.
const EVIDENCE_DIR = path.resolve(
  process.cwd(),
  '../../specs/dashboard-admin-002/evidence/baseline',
);

const administrator = {
  id: '1',
  name: 'Ana Referencia',
  role: 'ADMINISTRADOR',
  accountType: 'STAFF',
  mustChangePin: false,
};

const sale = {
  id: '9',
  saleNumber: 'V000009',
  orderId: '8',
  paymentId: '7',
  totalCents: '4500',
  soldAt: '2026-11-24T18:00:00.000Z',
  method: 'CASH',
};

const cashSession = {
  id: '4',
  employeeId: '1',
  openedAt: '2026-11-24T15:00:00.000Z',
  closedAt: null,
  closedByEmployeeId: null,
  exceptionalCloseReason: null,
  openingAmountCents: '50000',
  expectedCashCents: null,
  countedCashCents: null,
  differenceCents: null,
  cashSalesCents: '83000',
  successfulPayments: '4',
  computedExpectedCashCents: '133000',
};

function dashboardSummary(url: string) {
  const query = new URL(url).searchParams;
  const from = query.get('from')!;
  const to = query.get('to')!;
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
    const json = (data: unknown, status = 200) =>
      route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(data) });

    if (pathname === '/api/v1/auth/me') return json({ data: administrator });
    if (pathname === '/api/v1/auth/csrf') return json({ data: { csrfToken: 'da002-ref-csrf' } });
    if (request.method() !== 'GET') return json({ code: 'NOT_FOUND' }, 404);

    if (pathname === '/api/v1/admin/dashboard/summary') {
      return json({ data: dashboardSummary(request.url()) });
    }
    if (pathname === '/api/v1/admin/dashboard/sales-series') {
      return json({ data: salesSeriesForUrl(request.url()) });
    }
    if (pathname === '/api/v1/admin/dashboard/product-ranking') {
      return json({ data: productRankingForUrl(request.url(), twelveMovementItems) });
    }
    if (pathname === '/api/v1/admin/dashboard/no-movement-products') {
      return json({ data: noMovementForUrl(request.url(), []) });
    }
    if (pathname === '/api/v1/admin/dashboard/category-participation') {
      return json({ data: categoryParticipationForUrl(request.url()) });
    }
    if (pathname === '/api/v1/cash-sessions/current') return json({ data: cashSession });
    if (pathname === '/api/v1/sales') {
      return json({ data: [sale], page: { limit: 5, nextCursor: null } });
    }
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
    if (pathname === '/api/v1/admin/categories') {
      return json({ data: [], page: { limit: 20, nextCursor: null } });
    }
    return json({ code: 'NOT_FOUND' }, 404);
  });
}

async function settle(page: Page): Promise<void> {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.waitForLoadState('load');
  await page.evaluate(async () => {
    await document.fonts?.ready;
  });
  await page.addStyleTag({
    content:
      '*,*::before,*::after{animation-duration:0s!important;transition-duration:0s!important;caret-color:transparent!important}',
  });
}

const INICIO_VIEWPORTS = [
  { width: 1440, height: 900 },
  { width: 1280, height: 800 },
  { width: 768, height: 1024 },
  { width: 390, height: 844 },
];

for (const viewport of INICIO_VIEWPORTS) {
  test(`DA2-00 baseline Inicio ${viewport.width}x${viewport.height}`, async ({ page, context }) => {
    await page.setViewportSize(viewport);
    await mock(context);
    await page.goto('/terminal/administracion');
    await expect(page.getByRole('heading', { name: 'Resumen del periodo' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Series de ventas' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Ranking de productos' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Activos sin movimiento' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Participación por categorías' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Caja actual' })).toBeVisible();
    await settle(page);
    await page.screenshot({
      path: path.join(EVIDENCE_DIR, `inicio-${viewport.width}x${viewport.height}.png`),
      fullPage: true,
      animations: 'disabled',
    });
  });
}

for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
  test(`DA2-00 baseline Caja ${viewport.width}x${viewport.height}`, async ({ page, context }) => {
    await page.setViewportSize(viewport);
    await mock(context);
    await page.goto('/terminal/administracion/caja');
    await expect(page.getByRole('heading', { name: 'Historial de caja' })).toBeVisible();
    await settle(page);
    await page.screenshot({
      path: path.join(EVIDENCE_DIR, `caja-${viewport.width}x${viewport.height}.png`),
      fullPage: true,
      animations: 'disabled',
    });
  });
}
