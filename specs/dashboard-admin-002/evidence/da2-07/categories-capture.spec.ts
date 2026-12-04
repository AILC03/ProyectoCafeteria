import { expect, test, type BrowserContext } from '@playwright/test';
import path from 'node:path';
import { categoryParticipationForUrl } from '../src/test/categoryFixture';

// TEMPORAL (DA2-07): captura de Catálogo y Participación de Categorías.
const EVIDENCE_DIR = path.resolve(process.cwd(), '../../specs/dashboard-admin-002/evidence/da2-07');

const administrator = {
  id: '1',
  name: 'Ana Referencia',
  role: 'ADMINISTRADOR',
  accountType: 'STAFF',
  mustChangePin: false,
};

async function mock(context: BrowserContext): Promise<void> {
  await context.route('**/api/v1/**', async (route) => {
    const request = route.request();
    const pathname = new URL(request.url()).pathname;
    const json = (data: unknown) =>
      route.fulfill({ contentType: 'application/json', body: JSON.stringify(data) });
    if (pathname === '/api/v1/auth/me') return json({ data: administrator });
    if (pathname === '/api/v1/auth/csrf') return json({ data: { csrfToken: 'da2-07' } });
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
          {
            id: '2',
            name: 'Panadería',
            isActive: false,
            deletedAt: null,
            createdAt: '2026-01-01T12:00:00.000Z',
          },
        ],
        page: { limit: 20, nextCursor: null },
      });
    }
    if (pathname === '/api/v1/admin/dashboard/category-participation') {
      return json({ data: categoryParticipationForUrl(request.url()) });
    }
    if (pathname.startsWith('/api/v1/admin/')) {
      return json({ data: [], page: { limit: 20, nextCursor: null } });
    }
    return json({ code: 'NOT_FOUND' });
  });
}

for (const viewport of [
  { width: 1440, height: 900 },
  { width: 390, height: 844 },
]) {
  for (const [name, path_] of [
    ['catalogo', '/terminal/administracion/categorias'],
    ['participacion', '/terminal/administracion/categorias?vista=participacion'],
  ] as const) {
    test(`DA2-07 ${name} ${viewport.width}x${viewport.height}`, async ({ page, context }) => {
      await page.setViewportSize(viewport);
      await mock(context);
      await page.goto(path_);
      if (name === 'participacion') {
        await expect(
          page.getByRole('heading', { name: 'Participación por categorías' }),
        ).toBeVisible();
      } else {
        await expect(page.getByRole('heading', { name: 'Categorías', exact: true })).toBeVisible();
      }
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
      await page.addStyleTag({
        content:
          '*,*::before,*::after{animation-duration:0s!important;transition-duration:0s!important;caret-color:transparent!important}.skip-link{visibility:hidden!important}',
      });
      await page.screenshot({
        path: path.join(EVIDENCE_DIR, `${name}-${viewport.width}x${viewport.height}.png`),
        fullPage: true,
        animations: 'disabled',
      });
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow).toBeLessThanOrEqual(0);
    });
  }
}
