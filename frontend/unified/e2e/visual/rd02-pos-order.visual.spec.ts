import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { assertHealthyPage, createIsolatedContext, ORIGINS, waitForVisualStability } from './capture.helpers.ts';
import { SYNTHETIC_ACTORS } from './fixtures.ts';

const CASHIER = { ...SYNTHETIC_ACTORS.CAJERO, id: '2' };

const OPEN_CASH = {
  id: '1',
  employeeId: CASHIER.id,
  openedAt: '2099-01-01T12:00:00.000Z',
  closedAt: null,
  closedByEmployeeId: null,
  exceptionalCloseReason: null,
  openingAmountCents: '50000',
  expectedCashCents: null,
  countedCashCents: null,
  differenceCents: null,
  cashSalesCents: '0',
  successfulPayments: '0',
  computedExpectedCashCents: '50000',
};

test('RD-02 POS order ticket and customization', async ({ browser }, testInfo) => {
  const session = await createIsolatedContext(browser, {
    viewport: { width: 1280, height: 800 },
    actor: CASHIER,
    apiMocks: {
      extraHandlers: [
        async (route, pathname, method) => {
          if (pathname !== '/api/v1/cash-sessions/current' || method !== 'GET') return false;
          await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({ data: OPEN_CASH }),
          });
          return true;
        },
      ],
    },
  });

  try {
    await session.page.goto(`${ORIGINS.unified}/terminal/pos`);
    await expect(session.page.getByRole('heading', { name: 'Punto de venta' })).toBeVisible();
    await session.page.getByRole('button', { name: /Personalizar.*Americano/ }).click();

    const dialog = session.page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await waitForVisualStability(session.page);
    await session.page.screenshot({
      path: testInfo.outputPath('rd02-customization-1280x800.png'),
    });

    const medium = dialog.getByRole('button', { name: /Mediano/ });
    if (await medium.count() > 0) await medium.click();
    await dialog.getByRole('button', { name: 'Confirmar personalización' }).click();
    await expect(session.page.getByRole('heading', { name: 'Líneas de la orden' })).toBeVisible();
    await expect(session.page.getByText('Americano Clásico').first()).toBeVisible();
    await waitForVisualStability(session.page);
    await assertHealthyPage(session.page, session.monitor, session.apiMock);

    const accessibility = await new AxeBuilder({ page: session.page })
      .include('.terminal-pos')
      .analyze();
    expect(accessibility.violations).toEqual([]);

    await session.page.screenshot({
      path: testInfo.outputPath('rd02-order-ticket-1280x800.png'),
    });
  } finally {
    await session.close();
  }
});
