import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { assertHealthyPage, createIsolatedContext, ORIGINS, waitForVisualStability } from './capture.helpers.ts';
import { SYNTHETIC_ACTORS } from './fixtures.ts';

const SALES = [
  {
    id: '9', saleNumber: 'V000009', orderId: '7', paymentId: '8', soldAt: '2099-01-01T12:00:00.000Z',
    method: 'CASH', totalCents: '6500',
  },
  {
    id: '10', saleNumber: 'V000010', orderId: '8', paymentId: '11', soldAt: '2099-01-01T12:10:00.000Z',
    method: 'STRIPE', totalCents: '12000',
  },
];
const SUMMARY = { count: '2', totalCents: '18500', cashCents: '6500', stripeCents: '12000' };
const TICKET = {
  saleId: '9', saleNumber: 'V000009', orderFolio: 'A000007', soldAt: '2099-01-01T12:00:00.000Z',
  currency: 'MXN', totalCents: '6500', cashReceivedCents: '7000', changeCents: '500',
  items: [{ productName: 'Latte', quantity: 1, unitPriceCents: '6500', lineTotalCents: '6500' }],
  registration: null,
};

test('RD-03 history list and reprint', async ({ browser }, testInfo) => {
  const session = await createIsolatedContext(browser, {
    viewport: { width: 1280, height: 800 },
    actor: SYNTHETIC_ACTORS.CAJERO,
    apiMocks: {
      extraHandlers: [
        async (route, pathname, method) => {
          if (method !== 'GET') return false;
          if (pathname === '/api/v1/sales') {
            await route.fulfill({
              status: 200,
              contentType: 'application/json',
              body: JSON.stringify({ data: SALES, page: { limit: 20, nextCursor: null } }),
            });
            return true;
          }
          if (pathname === '/api/v1/sales/summary') {
            await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: SUMMARY }) });
            return true;
          }
          if (pathname === '/api/v1/sales/9/ticket') {
            await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: TICKET }) });
            return true;
          }
          return false;
        },
      ],
    },
  });

  try {
    await session.page.goto(`${ORIGINS.unified}/terminal/historial`);
    await expect(session.page.getByRole('heading', { name: 'Historial y ventas' })).toBeVisible();
    await expect(session.page.getByRole('cell', { name: 'V000009', exact: true })).toBeVisible();
    await waitForVisualStability(session.page);
    await assertHealthyPage(session.page, session.monitor, session.apiMock);

    const accessibility = await new AxeBuilder({ page: session.page })
      .include('.terminal-history')
      .analyze();
    expect(accessibility.violations).toEqual([]);
    await session.page.screenshot({ path: testInfo.outputPath('rd03-history-1280x800.png') });

    await session.page.getByRole('button', { name: 'Ver ticket V000009' }).click();
    await expect(session.page.getByRole('heading', { name: 'Ticket reimpreso' })).toBeVisible();
    await waitForVisualStability(session.page);
    await session.page.screenshot({ path: testInfo.outputPath('rd03-history-ticket-1280x800.png') });
  } finally {
    await session.close();
  }
});
