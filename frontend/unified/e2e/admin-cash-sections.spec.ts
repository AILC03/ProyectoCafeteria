import AxeBuilder from '@axe-core/playwright';
import { expect, test, type BrowserContext } from '@playwright/test';

// DA2-08: aislamiento de secciones de Caja con mocks.
const administrator = {
  id: '1',
  name: 'Ana',
  role: 'ADMINISTRADOR',
  accountType: 'STAFF',
  mustChangePin: false,
};

type State = { history: number; current: number; writes: string[] };

async function mock(context: BrowserContext): Promise<State> {
  const state: State = { history: 0, current: 0, writes: [] };
  await context.route('**/api/v1/**', async (route) => {
    const request = route.request();
    const pathname = new URL(request.url()).pathname;
    const json = (data: unknown, status = 200) =>
      route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(data) });
    if (pathname === '/api/v1/auth/me') return json({ data: administrator });
    if (pathname === '/api/v1/auth/csrf') return json({ data: { csrfToken: 'da2-08' } });
    if (request.method() !== 'GET') {
      state.writes.push(`${request.method()} ${pathname}`);
      return json({ code: 'NOT_FOUND' }, 404);
    }
    if (pathname === '/api/v1/admin/cash-sessions') {
      state.history += 1;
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
    if (pathname === '/api/v1/cash-sessions/current') {
      state.current += 1;
      return json({ data: null });
    }
    return json({ code: 'NOT_FOUND' }, 404);
  });
  return state;
}

test.describe('DA2-08 Caja por secciones', () => {
  test('Historial es la entrada y no consulta la caja actual', async ({ page, context }) => {
    const state = await mock(context);
    await page.goto('/terminal/administracion/caja');

    const nav = page.getByRole('navigation', { name: 'Secciones de caja' });
    await expect(nav.getByRole('link', { name: 'Historial de caja' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    await expect(page.getByRole('heading', { name: 'Historial de caja' })).toBeVisible();
    await expect(page.getByText('No hay cajas que coincidan con el periodo y los filtros.')).toBeVisible();
    expect(state.history).toBeGreaterThan(0);
    expect(state.current).toBe(0);
    expect(state.writes).toEqual([]);
  });

  test('Caja del turno no consulta el historial y conserva sus campos', async ({ page, context }) => {
    const state = await mock(context);
    await page.goto('/terminal/administracion/caja?vista=turno');

    await expect(page.getByRole('heading', { name: 'Caja del turno' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Caja cerrada' })).toBeVisible();
    await expect(page.getByLabel('Fondo inicial (MXN)')).toBeVisible();
    expect(state.current).toBeGreaterThan(0);
    expect(state.history).toBe(0);

    const violations = (await new AxeBuilder({ page }).include('.admin-cash').analyze()).violations;
    expect(violations).toEqual([]);
  });

  test('Atrás/Adelante mantiene la sección y no dispara el historial oculto', async ({ page, context }) => {
    const state = await mock(context);
    await page.goto('/terminal/administracion/caja');
    const nav = page.getByRole('navigation', { name: 'Secciones de caja' });
    await nav.getByRole('link', { name: 'Caja del turno' }).click();
    await expect(page.getByRole('heading', { name: 'Caja del turno' })).toBeVisible();
    const historyCalls = state.history;

    await page.goBack();
    await expect(page.getByRole('heading', { name: 'Historial de caja' })).toBeVisible();
    await expect(page).toHaveURL(/\/terminal\/administracion\/caja$/);
    expect(state.history).toBeGreaterThan(historyCalls);
  });

  test('las secciones caben a 390 px sin desbordar', async ({ page, context }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await mock(context);
    await page.goto('/terminal/administracion/caja?vista=turno');
    await expect(page.getByRole('heading', { name: 'Caja del turno' })).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });
});
