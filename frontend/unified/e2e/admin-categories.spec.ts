import AxeBuilder from '@axe-core/playwright';
import { expect, test, type BrowserContext } from '@playwright/test';
import { categoryParticipationForUrl } from '../src/test/categoryFixture';

// DA2-07: secciones de Categorías con mocks. No acredita API real.
const administrator = {
  id: '1',
  name: 'Ana',
  role: 'ADMINISTRADOR',
  accountType: 'STAFF',
  mustChangePin: false,
};

const category = {
  id: '1',
  name: 'Café Caliente',
  isActive: true,
  deletedAt: null,
  createdAt: '2026-01-01T12:00:00.000Z',
};

type State = { participation: URLSearchParams[]; categories: string[]; writes: string[] };

async function mock(context: BrowserContext): Promise<State> {
  const state: State = { participation: [], categories: [], writes: [] };
  await context.route('**/api/v1/**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const pathname = url.pathname;
    const json = (data: unknown, status = 200) =>
      route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(data) });

    if (pathname === '/api/v1/auth/me') return json({ data: administrator });
    if (pathname === '/api/v1/auth/csrf') return json({ data: { csrfToken: 'da2-07' } });
    if (request.method() !== 'GET') {
      state.writes.push(`${request.method()} ${pathname}`);
      return json({ code: 'NOT_FOUND' }, 404);
    }
    if (pathname === '/api/v1/admin/categories') {
      state.categories.push(url.search);
      return json({ data: [category], page: { limit: 20, nextCursor: null } });
    }
    if (pathname === '/api/v1/admin/dashboard/category-participation') {
      state.participation.push(url.searchParams);
      return json({ data: categoryParticipationForUrl(request.url()) });
    }
    if (pathname.startsWith('/api/v1/admin/')) {
      return json({ data: [], page: { limit: 20, nextCursor: null } });
    }
    return json({ code: 'NOT_FOUND' }, 404);
  });
  return state;
}

test.describe('DA2-07 Categorías', () => {
  test('catálogo inicial sin consultar participación', async ({ page, context }) => {
    const state = await mock(context);
    await page.goto('/terminal/administracion/categorias');

    const nav = page.getByRole('navigation', { name: 'Secciones de categorías' });
    await expect(nav.getByRole('link', { name: 'Catálogo' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    await expect(page.getByRole('heading', { name: 'Categorías', exact: true })).toBeVisible();
    await expect(page.getByLabel('Método de pago')).toHaveCount(0);
    expect(state.participation).toEqual([]);
    expect(state.writes).toEqual([]);
  });

  test('Participación conserva advertencia, denominador y CSV', async ({ page, context }) => {
    const state = await mock(context);
    await page.goto('/terminal/administracion/categorias?vista=participacion');

    await expect(page.getByRole('heading', { name: 'Participación por categorías' })).toBeVisible();
    await expect(page.getByText(/Categoría vigente y reclasificación histórica/)).toBeVisible();
    expect(state.participation[0]!.get('metric')).toBe('units');
    expect(state.participation[0]!.get('from')).toMatch(/T08:00:00\.000Z$/);
    expect(state.categories).toEqual([]);
    await expect(
      page.getByRole('button', { name: 'Descargar participación (CSV)' }),
    ).toBeVisible();

    await page.getByLabel('Método de pago').selectOption('CASH');
    await expect.poll(() => state.participation.at(-1)!.get('method')).toBe('CASH');
    await expect(page.getByRole('link', { name: 'Participación' })).toHaveAttribute(
      'aria-current',
      'page',
    );

    const violations = (await new AxeBuilder({ page }).include('.terminal-admin').analyze())
      .violations;
    expect(violations).toEqual([]);
    expect(state.writes).toEqual([]);
  });

  test('las secciones caben a 390 px sin desbordar', async ({ page, context }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await mock(context);
    await page.goto('/terminal/administracion/categorias?vista=participacion');
    await expect(page.getByRole('heading', { name: 'Participación por categorías' })).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });
});
