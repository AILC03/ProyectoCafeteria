import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { assertHealthyPage, createIsolatedContext, ORIGINS, waitForVisualStability } from './capture.helpers.ts';
import { SYNTHETIC_ACTORS } from './fixtures.ts';

const SUMMARY = {
  id: '7', folio: 'A000007', customerId: null, customerName: null, guestName: 'Ana', status: 'EN_PREPARACION',
  createdAt: '2099-01-01T12:00:00.000Z',
};
const ORDER = {
  id: '7', folio: 'A000007', source: 'CASHIER', status: 'EN_PREPARACION', paymentMethod: 'CASH',
  totalCents: '6500', customerId: null, customerName: null, guestName: 'Ana',
  paymentExpiresAt: '2099-01-01T12:30:00.000Z', paidAt: '2099-01-01T12:05:00.000Z',
  readyAt: null, readyByEmployeeId: null, createdAt: '2099-01-01T12:00:00.000Z',
  items: [
    {
      id: '11', productId: '10', productName: 'Latte', basePriceCents: '6000', unitPriceCents: '6500',
      quantity: 1, lineTotalCents: '6500',
      options: [{ optionValueId: '5', groupName: 'Tamaño', optionName: 'Grande', surchargeCents: '500' }],
    },
  ],
};

test('RD-04 kitchen pass board', async ({ browser }, testInfo) => {
  const session = await createIsolatedContext(browser, {
    viewport: { width: 1280, height: 800 },
    actor: SYNTHETIC_ACTORS.PREPARACION,
    apiMocks: {
      extraHandlers: [
        async (route, pathname, method) => {
          if (method !== 'GET') return false;
          if (pathname === '/api/v1/preparation/orders') {
            await route.fulfill({
              status: 200,
              contentType: 'application/json',
              body: JSON.stringify({ data: [SUMMARY], page: { limit: 20, nextCursor: null } }),
            });
            return true;
          }
          if (pathname === '/api/v1/orders/7') {
            await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: ORDER }) });
            return true;
          }
          return false;
        },
      ],
    },
  });

  try {
    await session.page.goto(`${ORIGINS.unified}/terminal/cocina`);
    await expect(session.page.getByRole('heading', { name: 'Cocina', exact: true })).toBeVisible();
    await expect(session.page.getByRole('heading', { name: 'Orden A000007' })).toBeVisible();
    await expect(session.page.getByText('Grande')).toBeVisible();
    await waitForVisualStability(session.page);
    await assertHealthyPage(session.page, session.monitor, session.apiMock);

    const accessibility = await new AxeBuilder({ page: session.page })
      .include('.terminal-kitchen')
      .analyze();
    expect(accessibility.violations).toEqual([]);

    await session.page.screenshot({ path: testInfo.outputPath('rd04-kitchen-1280x800.png') });
  } finally {
    await session.close();
  }
});
