import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { assertHealthyPage, createIsolatedContext, ORIGINS, waitForVisualStability } from './capture.helpers.ts';
import { SYNTHETIC_ACTORS } from './fixtures.ts';

const ADMIN = { ...SYNTHETIC_ACTORS.ADMINISTRADOR, id: '1' };
const CATEGORIES = [
  { id: '1', name: 'Café Caliente', isActive: true, deletedAt: null, createdAt: '2099-01-01T12:00:00.000Z' },
];
const PRODUCTS = [
  {
    id: '10', categoryId: '1', name: 'Americano Clásico', description: 'Espresso doble con agua caliente.',
    basePriceCents: '4500', imageUrl: null, imagePublicId: null, imageVersion: null,
    isAvailable: true, deletedAt: null, createdAt: '2099-01-01T12:00:00.000Z', updatedAt: '2099-01-01T12:00:00.000Z',
  },
  {
    id: '11', categoryId: '1', name: 'Latte Frío', description: 'Espresso sobre hielo con leche.',
    basePriceCents: '6500', imageUrl: null, imagePublicId: null, imageVersion: null,
    isAvailable: false, deletedAt: null, createdAt: '2099-01-01T12:00:00.000Z', updatedAt: '2099-01-01T12:00:00.000Z',
  },
];

test('RD-05 admin catalog', async ({ browser }, testInfo) => {
  const session = await createIsolatedContext(browser, {
    viewport: { width: 1280, height: 800 },
    actor: ADMIN,
    apiMocks: {
      extraHandlers: [
        async (route, pathname, method) => {
          if (method !== 'GET') return false;
          if (pathname === '/api/v1/admin/products') {
            await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: PRODUCTS, page: { limit: 20, nextCursor: null } }) });
            return true;
          }
          if (pathname === '/api/v1/admin/categories') {
            await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: CATEGORIES, page: { limit: 20, nextCursor: null } }) });
            return true;
          }
          if (pathname === '/api/v1/admin/option-groups') {
            await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: [], page: { limit: 20, nextCursor: null } }) });
            return true;
          }
          return false;
        },
      ],
    },
  });

  try {
    await session.page.goto(`${ORIGINS.unified}/terminal/administracion/catalogo`);
    await expect(session.page.getByRole('heading', { name: 'Productos' })).toBeVisible();
    await expect(session.page.getByText('Americano Clásico', { exact: true })).toBeVisible();
    await waitForVisualStability(session.page);
    await assertHealthyPage(session.page, session.monitor, session.apiMock);

    const accessibility = await new AxeBuilder({ page: session.page })
      .include('.terminal-admin')
      .analyze();
    expect(accessibility.violations).toEqual([]);

    await session.page.screenshot({ path: testInfo.outputPath('rd05-admin-catalog-1280x800.png') });
  } finally {
    await session.close();
  }
});
