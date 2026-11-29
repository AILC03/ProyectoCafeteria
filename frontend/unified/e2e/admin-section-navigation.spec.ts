import AxeBuilder from '@axe-core/playwright';
import { expect, test, type BrowserContext } from '@playwright/test';

// DA2-01: cobertura E2E solo con mocks. No acredita API real.
const administrator = {
  id: '1',
  name: 'Ana',
  role: 'ADMINISTRADOR',
  accountType: 'STAFF',
  mustChangePin: false,
};

async function mock(context: BrowserContext): Promise<{ cashHistoryCalls: () => number }> {
  let cashHistoryCalls = 0;
  await context.route('**/api/v1/**', async (route) => {
    const request = route.request();
    const pathname = new URL(request.url()).pathname;
    const json = (data: unknown, status = 200) =>
      route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(data) });

    if (pathname === '/api/v1/auth/me') return json({ data: administrator });
    if (pathname === '/api/v1/auth/csrf') return json({ data: { csrfToken: 'da2-01-csrf' } });
    if (request.method() !== 'GET') return json({ code: 'NOT_FOUND' }, 404);
    if (pathname === '/api/v1/admin/cash-sessions') {
      cashHistoryCalls += 1;
      return json({
        data: [],
        summary: {
          sessionCount: '0',
          closedCount: '0',
          openCount: '0',
          shortageCents: '0',
          surplusCents: '0',
          differenceCount: '0',
        },
        page: { limit: 20, nextCursor: null },
      });
    }
    if (pathname === '/api/v1/cash-sessions/current') return json({ data: null });
    return json({ code: 'NOT_FOUND' }, 404);
  });
  return { cashHistoryCalls: () => cashHistoryCalls };
}

test.describe('DA2-01 navegación por secciones', () => {
  test('deep link, enlace y Atrás mantienen la sección en la URL', async ({ page, context }) => {
    await mock(context);
    await page.goto('/terminal/administracion/caja?vista=turno');

    const nav = page.getByRole('navigation', { name: 'Secciones de caja' });
    await expect(nav.getByRole('link', { name: 'Caja del turno' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    await expect(page.getByRole('heading', { name: 'Caja del turno' })).toBeVisible();

    await nav.getByRole('link', { name: 'Historial de caja' }).click();
    await expect(page).toHaveURL(/\/terminal\/administracion\/caja$/);
    await expect(page.getByRole('heading', { name: 'Historial de caja' })).toBeVisible();
    await expect(nav.getByRole('link', { name: 'Historial de caja' })).toHaveAttribute(
      'aria-current',
      'page',
    );

    await page.goBack();
    await expect(page).toHaveURL(/vista=turno/);
    await expect(page.getByRole('heading', { name: 'Caja del turno' })).toBeVisible();
  });

  test('una sección desconocida se normaliza sin romper la navegación', async ({ page, context }) => {
    await mock(context);
    await page.goto('/terminal/administracion/caja?vista=no-existe');

    await expect(page.getByRole('heading', { name: 'Historial de caja' })).toBeVisible();
    await expect(page).toHaveURL(/\/terminal\/administracion\/caja$/);
    await expect(page.getByRole('link', { name: 'Historial de caja' })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  test('el selector cabe sin desbordamiento y pasa axe a 390 px', async ({ page, context }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await mock(context);
    await page.goto('/terminal/administracion/caja');

    const nav = page.getByRole('navigation', { name: 'Secciones de caja' });
    await expect(nav).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);

    const violations = (await new AxeBuilder({ page }).include('.admin-sections').analyze())
      .violations;
    expect(violations).toEqual([]);
  });
});
