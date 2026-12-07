import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { assertHealthyPage, createIsolatedContext, ORIGINS, waitForVisualStability } from './capture.helpers.ts';
import { SYNTHETIC_ACTORS } from './fixtures.ts';

const ORDER = {
  id: '7', folio: 'A000007', customerName: 'Cliente Sintético', status: 'EN_PREPARACION', paymentMethod: 'CASH',
  totalCents: '6500', createdAt: '2099-01-01T12:00:00.000Z', paymentExpiresAt: '2099-01-01T12:30:00.000Z',
  paidAt: '2099-01-01T12:05:00.000Z', readyAt: null,
};
const DETAIL = {
  ...ORDER,
  source: 'MOBILE',
  items: [
    { productName: 'Latte Frío', quantity: 1, unitPriceCents: '6500', lineTotalCents: '6500' },
  ],
};

test('RD-08 client orders', async ({ browser }, testInfo) => {
  const session = await createIsolatedContext(browser, {
    viewport: { width: 390, height: 844 },
    actor: SYNTHETIC_ACTORS.CLIENTE,
    apiMocks: {
      extraHandlers: [
        async (route, pathname, method) => {
          if (method !== 'GET') return false;
          if (pathname === '/api/v1/customers/me/orders') {
            await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: [ORDER], page: { limit: 20, nextCursor: null } }) });
            return true;
          }
          if (pathname === '/api/v1/orders/7') {
            await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: DETAIL }) });
            return true;
          }
          return false;
        },
      ],
    },
  });

  try {
    await session.page.goto(`${ORIGINS.unified}/cliente/pedidos`);
    await expect(session.page.getByRole('heading', { name: 'Pedidos anteriores' })).toBeVisible();
    await expect(session.page.getByText('A000007', { exact: true })).toBeVisible();
    await waitForVisualStability(session.page);
    await assertHealthyPage(session.page, session.monitor, session.apiMock);

    const accessibility = await new AxeBuilder({ page: session.page })
      .include('.client-layout')
      .analyze();
    expect(accessibility.violations).toEqual([]);

    await session.page.screenshot({ path: testInfo.outputPath('rd08-client-orders-390x844.png') });
  } finally {
    await session.close();
  }
});
