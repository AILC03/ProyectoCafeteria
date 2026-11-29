import { expect, test, type BrowserContext } from '@playwright/test';
import path from 'node:path';
import { productRankingForUrl } from '../src/test/rankingFixture';

// TEMPORAL (DA2-06): captura de Catálogo y Ranking de Productos.
const EVIDENCE_DIR = path.resolve(process.cwd(), '../../specs/dashboard-admin-002/evidence/da2-06');

const administrator = {
  id: '1',
  name: 'Ana Referencia',
  role: 'ADMINISTRADOR',
  accountType: 'STAFF',
  mustChangePin: false,
};

const products = [
  {
    id: '2',
    categoryId: '1',
    name: 'Americano Clásico',
    description: 'Espresso doble con agua caliente.',
    basePriceCents: '4500',
    imageUrl: null,
    imagePublicId: null,
    imageVersion: null,
    isAvailable: true,
    deletedAt: null,
    createdAt: '2026-01-01T12:00:00.000Z',
    updatedAt: '2026-01-01T12:00:00.000Z',
  },
  {
    id: '3',
    categoryId: '1',
    name: 'Flat White de Especialidad Tostado Medio Origen Único Chiapas',
    description: 'Doble ristretto con microespuma sedosa.',
    basePriceCents: '7200',
    imageUrl: null,
    imagePublicId: null,
    imageVersion: null,
    isAvailable: false,
    deletedAt: null,
    createdAt: '2026-01-01T12:00:00.000Z',
    updatedAt: '2026-01-01T12:00:00.000Z',
  },
];

async function mock(context: BrowserContext): Promise<void> {
  await context.route('**/api/v1/**', async (route) => {
    const request = route.request();
    const pathname = new URL(request.url()).pathname;
    const json = (data: unknown) =>
      route.fulfill({ contentType: 'application/json', body: JSON.stringify(data) });
    if (pathname === '/api/v1/auth/me') return json({ data: administrator });
    if (pathname === '/api/v1/auth/csrf') return json({ data: { csrfToken: 'da2-06' } });
    if (pathname === '/api/v1/admin/products') {
      return json({ data: products, page: { limit: 20, nextCursor: null } });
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
      return json({ data: productRankingForUrl(request.url()) });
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
    ['catalogo', '/terminal/administracion/catalogo'],
    ['ranking', '/terminal/administracion/catalogo?vista=ranking'],
  ] as const) {
    test(`DA2-06 ${name} ${viewport.width}x${viewport.height}`, async ({ page, context }) => {
      await page.setViewportSize(viewport);
      await mock(context);
      await page.goto(path_);
      if (name === 'ranking') {
        await expect(page.getByRole('heading', { name: 'Ranking de productos' })).toBeVisible();
      } else {
        await expect(page.getByRole('heading', { name: 'Productos', exact: true })).toBeVisible();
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
