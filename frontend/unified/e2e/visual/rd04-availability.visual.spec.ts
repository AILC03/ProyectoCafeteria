import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { assertHealthyPage, createIsolatedContext, ORIGINS, waitForVisualStability } from './capture.helpers.ts';
import { SYNTHETIC_ACTORS } from './fixtures.ts';

const CATALOG = {
  data: {
    categories: [
      {
        id: '1', name: 'Café Caliente', isActive: true,
        products: [
          { id: '10', name: 'Americano Clásico', basePriceCents: '4500', isAvailable: true },
          { id: '11', name: 'Latte Frío', basePriceCents: '6500', isAvailable: false },
          { id: '12', name: 'Flat White de Especialidad', basePriceCents: '7200', isAvailable: true },
        ],
      },
      {
        id: '2', name: 'Panadería', isActive: true,
        products: [
          { id: '13', name: 'Croissant de Mantequilla', basePriceCents: '5200', isAvailable: true },
        ],
      },
    ],
    optionGroups: [
      { id: '1', name: 'Tamaño', values: [{ id: '1', name: 'Chico (8 oz)', isAvailable: true }, { id: '2', name: 'Grande (16 oz)', isAvailable: false }] },
    ],
  },
};

test('RD-04 availability controls', async ({ browser }, testInfo) => {
  const session = await createIsolatedContext(browser, {
    viewport: { width: 1280, height: 800 },
    actor: SYNTHETIC_ACTORS.CAJERO,
    apiMocks: {
      extraHandlers: [
        async (route, pathname, method) => {
          if (method !== 'GET' || pathname !== '/api/v1/availability') return false;
          await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(CATALOG) });
          return true;
        },
      ],
    },
  });

  try {
    await session.page.goto(`${ORIGINS.unified}/terminal/disponibilidad`);
    await expect(session.page.getByRole('heading', { name: 'Disponibilidad' })).toBeVisible();
    await session.page.getByText('Café Caliente', { exact: true }).click();
    await expect(session.page.getByText('Americano Clásico', { exact: true })).toBeVisible();
    await waitForVisualStability(session.page);
    await assertHealthyPage(session.page, session.monitor, session.apiMock);

    const accessibility = await new AxeBuilder({ page: session.page })
      .include('.terminal-availability')
      .analyze();
    expect(accessibility.violations).toEqual([]);

    await session.page.screenshot({ path: testInfo.outputPath('rd04-availability-1280x800.png') });
  } finally {
    await session.close();
  }
});
