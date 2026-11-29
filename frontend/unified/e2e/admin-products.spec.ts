import AxeBuilder from '@axe-core/playwright';
import { expect, test, type BrowserContext } from '@playwright/test';
import { noMovementForUrl } from '../src/test/noMovementFixture';
import { productRankingForUrl } from '../src/test/rankingFixture';

// DA2-06: secciones de Productos con mocks. No acredita API real.
const administrator = {
  id: '1',
  name: 'Ana',
  role: 'ADMINISTRADOR',
  accountType: 'STAFF',
  mustChangePin: false,
};

const product = {
  id: '2',
  categoryId: '1',
  name: 'Americano Clásico',
  description: 'Espresso doble',
  basePriceCents: '4500',
  imageUrl: null,
  imagePublicId: null,
  imageVersion: null,
  isAvailable: true,
  deletedAt: null,
  createdAt: '2026-01-01T12:00:00.000Z',
  updatedAt: '2026-01-01T12:00:00.000Z',
};

type State = { ranking: URLSearchParams[]; noMovement: URLSearchParams[]; products: string[] };

async function mock(context: BrowserContext): Promise<State> {
  const state: State = { ranking: [], noMovement: [], products: [] };
  await context.route('**/api/v1/**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const pathname = url.pathname;
    const json = (data: unknown, status = 200) =>
      route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(data) });

    if (pathname === '/api/v1/auth/me') return json({ data: administrator });
    if (pathname === '/api/v1/auth/csrf') return json({ data: { csrfToken: 'da2-06' } });
    if (request.method() !== 'GET') return json({ code: 'NOT_FOUND' }, 404);

    if (pathname === '/api/v1/admin/products') {
      state.products.push(url.search);
      return json({ data: [product], page: { limit: 20, nextCursor: null } });
    }
    if (pathname === '/api/v1/admin/categories') {
      return json({
        data: [
          {
            id: '1',
            name: 'Café Caliente',
            isActive: true,
            deletedAt: null,
            createdAt: '2026-01-01T12:00:00.000Z',
          },
        ],
        page: { limit: 20, nextCursor: null },
      });
    }
    if (pathname === '/api/v1/admin/dashboard/product-ranking') {
      state.ranking.push(url.searchParams);
      return json({ data: productRankingForUrl(request.url()) });
    }
    if (pathname === '/api/v1/admin/dashboard/no-movement-products') {
      state.noMovement.push(url.searchParams);
      return json({ data: noMovementForUrl(request.url(), []) });
    }
    if (pathname.startsWith('/api/v1/admin/')) {
      return json({ data: [], page: { limit: 20, nextCursor: null } });
    }
    return json({ code: 'NOT_FOUND' }, 404);
  });
  return state;
}

test.describe('DA2-06 Productos', () => {
  test('catálogo inicial sin consultas analíticas', async ({ page, context }) => {
    const state = await mock(context);
    await page.goto('/terminal/administracion/catalogo');

    const nav = page.getByRole('navigation', { name: 'Secciones de productos' });
    await expect(nav.getByRole('link', { name: 'Catálogo' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    await expect(page.getByRole('heading', { name: 'Productos', exact: true })).toBeVisible();
    await expect(page.getByRole('table')).toHaveCount(0);
    await expect(page.getByLabel('Método de pago')).toHaveCount(0);
    expect(state.ranking).toEqual([]);
    expect(state.noMovement).toEqual([]);
  });

  test('Ranking conserva periodo, método, orden del servidor y CSV', async ({ page, context }) => {
    const state = await mock(context);
    await page.goto('/terminal/administracion/catalogo?vista=ranking');

    await expect(page.getByRole('heading', { name: 'Ranking de productos' })).toBeVisible();
    expect(state.ranking[0]!.get('from')).toMatch(/T08:00:00\.000Z$/);
    expect(state.ranking[0]!.get('direction')).toBe('top');
    expect(state.products).toEqual([]);
    await expect(page.getByRole('button', { name: 'Descargar ranking (CSV)' })).toBeVisible();

    await page.getByLabel('Método de pago').selectOption('CASH');
    await expect.poll(() => state.ranking.at(-1)!.get('method')).toBe('CASH');
    expect(state.noMovement).toEqual([]);

    const violations = (await new AxeBuilder({ page }).include('.terminal-admin').analyze())
      .violations;
    expect(violations).toEqual([]);
  });

  test('Sin movimiento no consulta el ranking y avisa del universo', async ({ page, context }) => {
    const state = await mock(context);
    await page.goto('/terminal/administracion/catalogo?vista=sin-movimiento');

    await expect(page.getByRole('heading', { name: 'Activos sin movimiento' })).toBeVisible();
    expect(state.noMovement.length).toBeGreaterThan(0);
    expect(state.ranking).toEqual([]);
    expect(state.products).toEqual([]);
    await expect(page.getByRole('button', { name: 'Descargar sin movimiento (CSV)' })).toBeVisible();
  });

  test('las secciones caben a 390 px sin desbordar', async ({ page, context }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await mock(context);
    await page.goto('/terminal/administracion/catalogo?vista=ranking');
    await expect(page.getByRole('heading', { name: 'Ranking de productos' })).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });
});
