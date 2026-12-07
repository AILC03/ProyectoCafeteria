import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { assertHealthyPage, createIsolatedContext, ORIGINS, waitForVisualStability } from './capture.helpers.ts';

for (const viewport of [{ width: 390, height: 844 }, { width: 1280, height: 800 }]) {
  test(`RD-09 landing and status ${viewport.width}x${viewport.height}`, async ({ browser }, testInfo) => {
    const session = await createIsolatedContext(browser, { viewport, actor: null });

    try {
      await session.page.goto(`${ORIGINS.unified}/`);
      await expect(session.page.getByRole('heading', { name: 'Aplicación unificada de cafetería' })).toBeVisible();
      await waitForVisualStability(session.page);
      await assertHealthyPage(session.page, session.monitor, session.apiMock);

      const accessibility = await new AxeBuilder({ page: session.page }).analyze();
      expect(accessibility.violations).toEqual([]);
      expect(await session.page.evaluate(() => document.documentElement.scrollWidth))
        .toBeLessThanOrEqual(viewport.width);
      await session.page.screenshot({ path: testInfo.outputPath(`rd09-landing-${viewport.width}x${viewport.height}.png`) });

      await session.page.goto(`${ORIGINS.unified}/ruta-inexistente`);
      await expect(session.page.getByRole('heading', { name: 'Página no encontrada' })).toBeVisible();
      await waitForVisualStability(session.page);
      await session.page.screenshot({ path: testInfo.outputPath(`rd09-status-${viewport.width}x${viewport.height}.png`) });
    } finally {
      await session.close();
    }
  });
}
