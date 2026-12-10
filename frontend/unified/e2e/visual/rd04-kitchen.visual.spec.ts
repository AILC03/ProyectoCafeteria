import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { assertHealthyPage, createIsolatedContext, ORIGINS, waitForVisualStability } from './capture.helpers.ts';
import { SYNTHETIC_ACTORS } from './fixtures.ts';

const AREAS = [
  { id: '1', name: 'Principal', pendingParts: '1', pendingOrders: '1' },
  { id: '2', name: 'Barra', pendingParts: '2', pendingOrders: '2' },
];
const PART = {
  id: '3',
  orderId: '7',
  folio: 'A000007',
  customerName: null,
  guestName: 'Ana',
  paidAt: '2099-01-01T12:05:00.000Z',
  createdAt: '2099-01-01T12:05:00.000Z',
  status: 'PENDING',
  items: [
    { orderItemId: '11', productName: 'Latte', quantity: 1, options: [{ groupName: 'Tamaño', optionName: 'Grande' }] },
  ],
};

test('RD-04 pedidos pass board', async ({ browser }, testInfo) => {
  const session = await createIsolatedContext(browser, {
    viewport: { width: 1280, height: 800 },
    actor: SYNTHETIC_ACTORS.PREPARACION,
    apiMocks: {
      extraHandlers: [
        async (route, pathname, method) => {
          if (method !== 'GET') return false;
          if (pathname === '/api/v1/preparation/areas') {
            await route.fulfill({
              status: 200,
              contentType: 'application/json',
              body: JSON.stringify({ data: AREAS }),
            });
            return true;
          }
          if (pathname === '/api/v1/preparation/parts') {
            await route.fulfill({
              status: 200,
              contentType: 'application/json',
              body: JSON.stringify({ data: [PART], page: { limit: 20, nextCursor: null } }),
            });
            return true;
          }
          return false;
        },
      ],
    },
  });

  try {
    await session.page.goto(`${ORIGINS.unified}/terminal/cocina`);
    await expect(session.page.getByRole('heading', { name: 'Pedidos', exact: true })).toBeVisible();
    await expect(session.page.getByLabel('Área de preparación')).toHaveValue('1');
    await expect(session.page.getByRole('heading', { name: 'Principal' })).toBeVisible();
    await expect(session.page.getByRole('heading', { name: 'Orden A000007' })).toBeVisible();
    await expect(session.page.getByText('Grande')).toBeVisible();
    await waitForVisualStability(session.page);
    await assertHealthyPage(session.page, session.monitor, session.apiMock);

    const accessibility = await new AxeBuilder({ page: session.page })
      .include('.terminal-kitchen')
      .analyze();
    expect(accessibility.violations).toEqual([]);

    await session.page.screenshot({ path: testInfo.outputPath('rd04-pedidos-1280x800.png') });

    await session.page.setViewportSize({ width: 390, height: 844 });
    await expect(session.page.getByRole('heading', { name: 'Pedidos', exact: true })).toBeVisible();
    await expect(
      session.page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
    ).resolves.toBeLessThanOrEqual(0);
    await session.page.screenshot({ path: testInfo.outputPath('rd04-pedidos-390x844.png'), fullPage: true });
  } finally {
    await session.close();
  }
});
