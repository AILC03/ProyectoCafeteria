import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { assertHealthyPage, createIsolatedContext, ORIGINS, waitForVisualStability } from './capture.helpers.ts';
import { SYNTHETIC_ACTORS } from './fixtures.ts';

test('RD-07 client customization and cart', async ({ browser }, testInfo) => {
  const session = await createIsolatedContext(browser, {
    viewport: { width: 390, height: 844 },
    actor: SYNTHETIC_ACTORS.CLIENTE,
  });

  try {
    await session.page.goto(`${ORIGINS.unified}/cliente/menu`);
    await session.page.getByRole('button', { name: 'Personalizar Americano Clásico' }).click();
    const dialog = session.page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await waitForVisualStability(session.page);
    await session.page.screenshot({ path: testInfo.outputPath('rd07-client-customization-390x844.png') });

    const medium = dialog.getByRole('button', { name: /Mediano/ });
    if (await medium.count() > 0) await medium.click();
    await dialog.getByRole('button', { name: 'Añadir al carrito' }).click();
    await session.page.getByRole('button', { name: /Abrir carrito/ }).click();
    await expect(session.page.getByRole('heading', { name: 'Tu carrito' })).toBeVisible();
    await waitForVisualStability(session.page);
    await assertHealthyPage(session.page, session.monitor, session.apiMock);

    const accessibility = await new AxeBuilder({ page: session.page })
      .include('.client-cart-drawer')
      .analyze();
    expect(accessibility.violations).toEqual([]);

    await session.page.screenshot({ path: testInfo.outputPath('rd07-client-cart-390x844.png') });
  } finally {
    await session.close();
  }
});
