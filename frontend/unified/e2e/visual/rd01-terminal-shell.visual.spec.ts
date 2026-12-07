import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { assertHealthyPage, createIsolatedContext, ORIGINS, waitForVisualStability } from './capture.helpers.ts';
import { SYNTHETIC_ACTORS } from './fixtures.ts';

for (const viewport of [{ width: 1024, height: 768 }, { width: 1280, height: 800 }]) {
  test(`RD-01 terminal shell ${viewport.width}x${viewport.height}`, async ({ browser }, testInfo) => {
    const session = await createIsolatedContext(browser, {
      viewport,
      actor: SYNTHETIC_ACTORS.CAJERO,
    });

    try {
      await session.page.goto(`${ORIGINS.unified}/terminal/pos`);
      await expect(session.page.getByRole('heading', { name: 'Punto de venta' })).toBeVisible();
      await waitForVisualStability(session.page);
      await assertHealthyPage(session.page, session.monitor, session.apiMock);

      const header = session.page.locator('.pos-top-nav');
      await expect(header).toBeVisible();
      await expect(header.getByRole('link', { name: 'POS' })).toHaveAttribute('aria-current', 'page');

      const accessibility = await new AxeBuilder({ page: session.page })
        .include('.pos-top-nav')
        .analyze();
      expect(accessibility.violations).toEqual([]);

      expect(await session.page.evaluate(() => document.documentElement.scrollWidth))
        .toBeLessThanOrEqual(viewport.width);

      await session.page.screenshot({
        path: testInfo.outputPath(`rd01-shell-${viewport.width}x${viewport.height}.png`),
      });
    } finally {
      await session.close();
    }
  });
}
