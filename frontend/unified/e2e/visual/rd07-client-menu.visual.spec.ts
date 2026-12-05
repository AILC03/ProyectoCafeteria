import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { assertHealthyPage, createIsolatedContext, ORIGINS, waitForVisualStability } from './capture.helpers.ts';
import { SYNTHETIC_ACTORS } from './fixtures.ts';

for (const viewport of [{ width: 390, height: 844 }, { width: 1280, height: 800 }]) {
  test(`RD-07 client menu ${viewport.width}x${viewport.height}`, async ({ browser }, testInfo) => {
    const session = await createIsolatedContext(browser, {
      viewport,
      actor: SYNTHETIC_ACTORS.CLIENTE,
    });

    try {
      await session.page.goto(`${ORIGINS.unified}/cliente/menu`);
      await expect(session.page.getByRole('heading', { name: 'Menú', exact: true })).toBeVisible();
      await expect(session.page.getByRole('heading', { name: 'Americano Clásico' })).toBeVisible();
      await expect(session.page.getByRole('button', { name: 'Personalizar Americano Clásico' })).toBeVisible();
      await expect(session.page.getByText('Sin imagen').first()).toBeVisible();
      await waitForVisualStability(session.page);
      await assertHealthyPage(session.page, session.monitor, session.apiMock);

      const accessibility = await new AxeBuilder({ page: session.page })
        .include('.client-layout')
        .analyze();
      expect(accessibility.violations).toEqual([]);
      expect(await session.page.evaluate(() => document.documentElement.scrollWidth))
        .toBeLessThanOrEqual(viewport.width);

      await session.page.screenshot({
        path: testInfo.outputPath(`rd07-client-menu-${viewport.width}x${viewport.height}.png`),
      });
    } finally {
      await session.close();
    }
  });
}
