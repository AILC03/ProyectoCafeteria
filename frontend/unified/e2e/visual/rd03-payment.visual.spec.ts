import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { assertHealthyPage, createIsolatedContext, ORIGINS, waitForVisualStability } from './capture.helpers.ts';
import { SYNTHETIC_ACTORS } from './fixtures.ts';

const CASHIER = { ...SYNTHETIC_ACTORS.CAJERO, id: '2' };
const OPEN_CASH = {
  id: '1', employeeId: '2', openedAt: '2099-01-01T12:00:00.000Z', closedAt: null,
  closedByEmployeeId: null, exceptionalCloseReason: null, openingAmountCents: '0',
  expectedCashCents: null, countedCashCents: null, differenceCents: null,
  cashSalesCents: '0', successfulPayments: '0', computedExpectedCashCents: '0',
};
const SCANNED = {
  orderId: '7', orderFolio: 'A000007', totalCents: '6500',
  paymentExpiresAt: '2099-01-01T12:30:00.000Z',
  items: [{ productName: 'Latte', quantity: 1, options: [{ optionName: 'Grande' }] }],
};
const PAYMENT_RESULT = {
  payment: {
    id: '8', orderId: '7', method: 'CASH', status: 'SUCCEEDED', amountCents: '6500',
    currency: 'MXN', cashierId: '2', cashSessionId: '1', cashReceivedCents: '7000',
    changeCents: '500', confirmedAt: '2099-01-01T12:00:00.000Z',
  },
  sale: { id: '9', saleNumber: 'V000009', orderId: '7', paymentId: '8', totalCents: '6500', soldAt: '2099-01-01T12:00:00.000Z' },
  order: { id: '7', folio: 'A000007', status: 'EN_PREPARACION', paidAt: '2099-01-01T12:00:00.000Z' },
  ticket: { saleId: '9', path: '/api/v1/sales/9/ticket' },
};
const TICKET = {
  saleId: '9', saleNumber: 'V000009', orderFolio: 'A000007', soldAt: '2099-01-01T12:00:00.000Z',
  currency: 'MXN', totalCents: '6500', cashReceivedCents: '7000', changeCents: '500',
  items: [{ productName: 'Latte', quantity: 1, unitPriceCents: '6500', lineTotalCents: '6500' }],
  registration: {
    purpose: 'CUSTOMER_REGISTRATION', token: 'b'.repeat(43),
    qrPayload: `https://demo.test/cliente/registro-ticket#token=${'b'.repeat(43)}`,
    expiresAt: '2099-01-02T00:00:00.000Z',
  },
};

test('RD-03 payment and protected ticket', async ({ browser }, testInfo) => {
  const session = await createIsolatedContext(browser, {
    viewport: { width: 1280, height: 800 },
    actor: CASHIER,
    apiMocks: {
      extraHandlers: [
        async (route, pathname, method) => {
          if (method === 'GET' && pathname === '/api/v1/cash-sessions/current') {
            await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: OPEN_CASH }) });
            return true;
          }
          if (method === 'POST' && pathname === '/api/v1/cashier/orders/scan-cash-qr') {
            await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: SCANNED }) });
            return true;
          }
          if (method === 'POST' && pathname === '/api/v1/payments/cash') {
            await route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ data: PAYMENT_RESULT }) });
            return true;
          }
          if (method === 'GET' && pathname === '/api/v1/sales/9/ticket') {
            await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: TICKET }) });
            return true;
          }
          return false;
        },
      ],
    },
  });

  try {
    await session.page.goto(`${ORIGINS.unified}/terminal/cobro`);
    await expect(session.page.getByRole('heading', { name: 'Cobro en efectivo' })).toBeVisible();
    await session.page.getByLabel('Código QR o token').fill(`cafeteria:cash:${'A'.repeat(43)}`);
    await session.page.getByRole('button', { name: 'Cargar pedido' }).click();
    await expect(session.page.getByText('Orden A000007')).toBeVisible();
    await session.page.getByLabel('Efectivo recibido (MXN)').fill('70');
    await session.page.getByRole('button', { name: 'Confirmar cobro' }).click();
    await expect(session.page.getByRole('dialog', { name: 'Pago confirmado' })).toBeVisible();
    await waitForVisualStability(session.page);
    await session.page.screenshot({ path: testInfo.outputPath('rd03-payment-1280x800.png') });

    await session.page.getByRole('button', { name: 'Ver ticket' }).click();
    await expect(session.page.getByRole('heading', { name: 'Ticket V000009' })).toBeVisible();
    await waitForVisualStability(session.page);
    await assertHealthyPage(session.page, session.monitor, session.apiMock);

    const accessibility = await new AxeBuilder({ page: session.page })
      .include('.terminal-payment')
      .analyze();
    expect(accessibility.violations).toEqual([]);

    await session.page.screenshot({ path: testInfo.outputPath('rd03-ticket-1280x800.png') });
  } finally {
    await session.close();
  }
});
