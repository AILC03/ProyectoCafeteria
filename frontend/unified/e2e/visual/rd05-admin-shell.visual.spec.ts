import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { salesSeriesForUrl } from '../../src/test/seriesFixture';
import { productRankingForUrl } from '../../src/test/rankingFixture';
import { categoryParticipationForUrl } from '../../src/test/categoryFixture';
import { assertHealthyPage, createIsolatedContext, ORIGINS, waitForVisualStability } from './capture.helpers.ts';
import { SYNTHETIC_ACTORS } from './fixtures.ts';

const ADMIN = { ...SYNTHETIC_ACTORS.ADMINISTRADOR, id: '1' };

function summaryFor(url: string) {
  const q = new URL(url).searchParams;
  const from = q.get('from')!;
  const to = q.get('to')!;
  const duration = Date.parse(to) - Date.parse(from);
  return {
    generatedAt: '2026-11-24T18:30:00.000Z',
    currency: 'MXN',
    period: {
      from, to, timeZone: 'America/Tijuana',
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

test('RD-05 admin shell and dashboard', async ({ browser }, testInfo) => {
  const session = await createIsolatedContext(browser, {
    viewport: { width: 1280, height: 800 },
    actor: ADMIN,
    apiMocks: {
      extraHandlers: [
        async (route, pathname, method) => {
          if (method !== 'GET') return false;
          if (pathname === '/api/v1/admin/dashboard/summary') {
            await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: summaryFor(route.request().url()) }) });
            return true;
          }
          if (pathname === '/api/v1/admin/dashboard/sales-series') {
            await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: salesSeriesForUrl(route.request().url()) }) });
            return true;
          }
          if (pathname === '/api/v1/admin/dashboard/product-ranking') {
            await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: productRankingForUrl(route.request().url()) }) });
            return true;
          }
          if (pathname === '/api/v1/admin/dashboard/category-participation') {
            await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: categoryParticipationForUrl(route.request().url()) }) });
            return true;
          }
          return false;
        },
      ],
    },
  });

  try {
    await session.page.goto(`${ORIGINS.unified}/terminal/administracion`);
    await expect(session.page.getByRole('heading', { name: 'Administración' })).toBeVisible();
    await expect(session.page.getByRole('heading', { name: 'Resumen del periodo' })).toBeVisible();
    await expect(session.page.getByText('$885.00').first()).toBeVisible();
    await waitForVisualStability(session.page);
    await assertHealthyPage(session.page, session.monitor, session.apiMock);

    const accessibility = await new AxeBuilder({ page: session.page })
      .include('.terminal-admin')
      .analyze();
    expect(accessibility.violations).toEqual([]);

    await session.page.screenshot({ path: testInfo.outputPath('rd05-admin-1280x800.png') });
  } finally {
    await session.close();
  }
});
