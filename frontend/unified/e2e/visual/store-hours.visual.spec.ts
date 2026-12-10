import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { assertHealthyPage, createIsolatedContext, ORIGINS, waitForVisualStability } from './capture.helpers.ts';
import { SYNTHETIC_ACTORS } from './fixtures.ts';

const HOURS = Array.from({ length: 7 }, (_, dayOfWeek) => ({
  dayOfWeek,
  isOpen: true,
  opensAt: '08:00',
  closesAt: '22:00',
}));
const CLOSED_STATUS = {
  state: 'CLOSED',
  acceptingOrders: false,
  warningMinutes: 30,
  closesAt: null,
  nextOpen: { dayOffset: 1, dayOfWeek: 5, opensAt: '08:00' },
  timeZone: 'America/Tijuana',
};

test('STORE-HOURS admin configuration', async ({ browser }, testInfo) => {
  const session = await createIsolatedContext(browser, {
    viewport: { width: 1280, height: 900 },
    actor: SYNTHETIC_ACTORS.ADMINISTRADOR,
    apiMocks: {
      extraHandlers: [
        async (route, pathname, method) => {
          if (method === 'GET' && pathname === '/api/v1/admin/store') {
            await route.fulfill({
              status: 200,
              contentType: 'application/json',
              body: JSON.stringify({
                data: {
                  isPaused: false,
                  pausedAt: null,
                  warningMinutes: 30,
                  timeZone: 'America/Tijuana',
                  hours: HOURS,
                },
              }),
            });
            return true;
          }
          return false;
        },
      ],
    },
  });
  try {
    await session.page.goto(`${ORIGINS.unified}/terminal/administracion/horario`);
    await expect(session.page.getByRole('heading', { name: 'Horario de pedidos' })).toBeVisible();
    await expect(session.page.getByRole('button', { name: 'Pausar pedidos' })).toBeVisible();
    await waitForVisualStability(session.page);
    await assertHealthyPage(session.page, session.monitor, session.apiMock);
    const accessibility = await new AxeBuilder({ page: session.page })
      .include('.admin-store')
      .analyze();
    expect(accessibility.violations).toEqual([]);
    await session.page.screenshot({ path: testInfo.outputPath('store-hours-admin.png') });
  } finally {
    await session.close();
  }
});

test('STORE-HOURS customer closed notice', async ({ browser }, testInfo) => {
  const session = await createIsolatedContext(browser, {
    viewport: { width: 1280, height: 900 },
    actor: SYNTHETIC_ACTORS.CLIENTE,
    apiMocks: {
      extraHandlers: [
        async (route, pathname, method) => {
          if (method === 'GET' && pathname === '/api/v1/store/status') {
            await route.fulfill({
              status: 200,
              contentType: 'application/json',
              body: JSON.stringify({ data: CLOSED_STATUS }),
            });
            return true;
          }
          return false;
        },
      ],
    },
  });
  try {
    await session.page.goto(`${ORIGINS.unified}/cliente/menu`);
    await expect(session.page.getByText(/La cafetería está cerrada/)).toBeVisible();
    await waitForVisualStability(session.page);
    await assertHealthyPage(session.page, session.monitor, session.apiMock);
    const accessibility = await new AxeBuilder({ page: session.page })
      .include('.catalog-page')
      .analyze();
    expect(accessibility.violations).toEqual([]);
    await session.page.screenshot({ path: testInfo.outputPath('store-hours-customer-closed.png') });
  } finally {
    await session.close();
  }
});
