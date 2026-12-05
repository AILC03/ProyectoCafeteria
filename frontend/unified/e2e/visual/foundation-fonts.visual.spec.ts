import { expect, test } from '@playwright/test';
import {
  createIsolatedContext,
  launchIsolatedElectron,
  ORIGINS,
  waitForVisualStability,
} from './capture.helpers.ts';
import { SYNTHETIC_ACTORS } from './fixtures.ts';

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

async function blockExternalRequests(page: import('@playwright/test').Page): Promise<string[]> {
  const externalRequests: string[] = [];

  await page.route('**/*', async (route) => {
    const requestUrl = new URL(route.request().url());
    if (
      requestUrl.protocol === 'data:' ||
      requestUrl.protocol === 'blob:' ||
      LOCAL_HOSTS.has(requestUrl.hostname)
    ) {
      await route.fallback();
      return;
    }

    externalRequests.push(requestUrl.href);
    await route.abort('blockedbyclient');
  });

  return externalRequests;
}

async function readFontState(page: import('@playwright/test').Page) {
  return page.evaluate(async () => {
    await Promise.all([
      document.fonts.load('16px Archivo'),
      document.fonts.load('16px "Spline Sans Mono"'),
    ]);
    await document.fonts.ready;

    const regardedFontRequests = performance
      .getEntriesByType('resource')
      .map((entry) => entry.name)
      .filter((url) => /fonts\.googleapis|fonts\.gstatic|use\.typekit/.test(url));

    return {
      archivo: document.fonts.check('16px Archivo'),
      splineSansMono: document.fonts.check('16px "Spline Sans Mono"'),
      regardedFontRequests,
    };
  });
}

test('foundation fonts load locally without external requests', async ({ browser }, testInfo) => {
  const session = await createIsolatedContext(browser, {
    viewport: { width: 1280, height: 800 },
    actor: SYNTHETIC_ACTORS.CAJERO,
  });

  try {
    const externalRequests = await blockExternalRequests(session.page);
    await session.page.goto(`${ORIGINS.unified}/terminal/acceso`);
    await waitForVisualStability(session.page);

    const result = await readFontState(session.page);

    expect(result.archivo).toBe(true);
    expect(result.splineSansMono).toBe(true);
    expect(result.regardedFontRequests).toEqual([]);
    expect(externalRequests).toEqual([]);

    await session.page.screenshot({ path: testInfo.outputPath('rd00b-fonts-chromium.png') });
  } finally {
    await session.close();
  }
});

test('foundation fonts load in Electron without external requests', async ({ browser }, testInfo) => {
  void browser;
  const session = await launchIsolatedElectron({
    actor: SYNTHETIC_ACTORS.CAJERO,
    viewport: { width: 1280, height: 800 },
  });

  try {
    const externalRequests = await blockExternalRequests(session.page);
    await session.page.goto(`${ORIGINS.unified}/terminal/acceso`);
    await waitForVisualStability(session.page);

    const result = await readFontState(session.page);

    expect(result.archivo).toBe(true);
    expect(result.splineSansMono).toBe(true);
    expect(result.regardedFontRequests).toEqual([]);
    expect(externalRequests).toEqual([]);

    await session.page.screenshot({ path: testInfo.outputPath('rd00b-fonts-electron.png') });
  } finally {
    await session.close();
  }
});
