import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { assertHealthyPage, createIsolatedContext, ORIGINS, waitForVisualStability } from './capture.helpers.ts';
import { SYNTHETIC_ACTORS } from './fixtures.ts';

const ADMIN = { ...SYNTHETIC_ACTORS.ADMINISTRADOR, id: '1' };
const ORDERS = [
  {
    id: '7', folio: 'A000007', source: 'CASHIER', status: 'PENDIENTE_PAGO', paymentMethod: 'CASH',
    totalCents: '6500', customerId: null, customerName: null, guestName: 'Ana',
    paymentExpiresAt: '2099-01-01T12:30:00.000Z', paidAt: null, readyAt: null,
    createdAt: '2099-01-01T12:00:00.000Z',
  },
  {
    id: '8', folio: 'A000008', source: 'MOBILE', status: 'EN_PREPARACION', paymentMethod: 'STRIPE',
    totalCents: '12000', customerId: '5', customerName: 'Cliente Sintético', guestName: null,
    paymentExpiresAt: '2099-01-01T12:30:00.000Z', paidAt: '2099-01-01T12:05:00.000Z', readyAt: null,
    createdAt: '2099-01-01T12:02:00.000Z',
  },
];

test('RD-05 admin orders', async ({ browser }, testInfo) => {
  const session = await createIsolatedContext(browser, {
    viewport: { width: 1280, height: 800 },
    actor: ADMIN,
    apiMocks: {
      extraHandlers: [
        async (route, pathname, method) => {
          if (method !== 'GET' || pathname !== '/api/v1/admin/orders') return false;
          await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({ data: ORDERS, page: { limit: 20, nextCursor: null } }),
          });
          return true;
        },
      ],
    },
  });

  try {
    await session.page.goto(`${ORIGINS.unified}/terminal/administracion/pedidos`);
    await expect(session.page.getByRole('heading', { name: 'Pedidos' })).toBeVisible();
    await expect(session.page.getByRole('cell', { name: 'A000007' })).toBeVisible();
    await waitForVisualStability(session.page);
    await assertHealthyPage(session.page, session.monitor, session.apiMock);

    const accessibility = await new AxeBuilder({ page: session.page })
      .include('.terminal-admin')
      .analyze();
    expect(accessibility.violations).toEqual([]);

    await session.page.screenshot({ path: testInfo.outputPath('rd05-admin-orders-1280x800.png') });
  } finally {
    await session.close();
  }
});
