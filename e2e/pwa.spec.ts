import type { Page } from '@playwright/test';

import en from '@/messages/en.json' with { type: 'json' };
import tr from '@/messages/tr.json' with { type: 'json' };

import { expect, test } from './test';

/**
 * PWA (WEB-057): manifest + simgeler, service worker kaydı ve çevrimdışı sayfası (üretim derlemesi). Öteki
 * dosyalarda service worker kapalıdır (`playwright.config.ts` `serviceWorkers: 'block'`); burada açılır.
 */
test.use({ serviceWorkers: 'allow' });

/** Sayfanın service worker'ı etkin olup sayfayı denetleyene kadar bekler; betik adresini döndürür. */
async function controlledBy(page: Page): Promise<string> {
  return page.evaluate(async () => {
    const registration = await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) {
      await new Promise((resolve) =>
        navigator.serviceWorker.addEventListener('controllerchange', resolve, { once: true }),
      );
    }
    return registration.active!.scriptURL;
  });
}

/** Önbellekteki bütün adreslerin yolları (önbellek adı → yollar). */
async function cachedPaths(page: Page): Promise<Record<string, string[]>> {
  return page.evaluate(async () => {
    const result: Record<string, string[]> = {};
    for (const name of await caches.keys()) {
      const cache = await caches.open(name);
      result[name] = (await cache.keys()).map((r) => new URL(r.url).pathname).sort();
    }
    return result;
  });
}

test('manifest, simgeler ve tema rengi head’de; dosyalar sunuluyor', async ({ page, request }) => {
  await page.goto('/');
  const manifest = await page.locator('link[rel="manifest"]').getAttribute('href');
  expect(manifest).toBe('/pwa/manifest.tr.webmanifest');
  await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveAttribute(
    'href',
    '/pwa/apple-touch-icon.png',
  );
  await expect(page.locator('meta[name="theme-color"]')).toHaveCount(2);

  const res = await request.get(manifest!);
  expect(res.headers()['content-type']).toContain('application/manifest+json');
  const body = await res.json();
  expect(body).toMatchObject({ name: tr.pwa.name, start_url: '/', display: 'standalone' });
  for (const icon of body.icons as { src: string }[]) {
    const image = await request.get(icon.src);
    expect(image.status(), icon.src).toBe(200);
    expect(image.headers()['content-type']).toBe('image/png');
  }

  await page.goto('/en');
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute(
    'href',
    '/pwa/manifest.en.webmanifest',
  );
});

test('service worker kaydolur; önbellekte yalnız kabuk dosyaları var', async ({ page }) => {
  await page.goto('/');
  expect(await controlledBy(page)).toMatch(/\/sw\.js$/);
  // Gezinilen sayfalar ve API yanıtları önbelleğe girmez.
  await page.goto('/kulupler');
  await controlledBy(page);
  const caches = await cachedPaths(page);
  const names = Object.keys(caches);
  expect(names).toHaveLength(1);
  expect(names[0]).toMatch(/^koro-shell-[0-9a-f]{16}$/);
  const paths = caches[names[0]!]!;
  expect(paths).toContain('/pwa/offline.tr.html');
  expect(paths).toContain('/pwa/offline.en.html');
  for (const path of paths) expect(path).toMatch(/^\/pwa\/[\w.-]+$/);
});

test('bağlantı yokken gezinme dilin çevrimdışı sayfasını gösterir', async ({ page, context }) => {
  await page.goto('/');
  await controlledBy(page);

  await context.setOffline(true);
  try {
    await page.goto('/kulupler');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(tr.pwa.offline.heading);
    await expect(page.getByRole('link', { name: tr.pwa.offline.retry })).toBeVisible();
    expect(new URL(page.url()).pathname).toBe('/kulupler');

    await page.goto('/en/kulupler');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(en.pwa.offline.heading);
  } finally {
    await context.setOffline(false);
  }

  // Bağlantı gelince aynı adres gerçek sayfayı açar (çevrimdışı sayfası önbellekten gelmez).
  await page.goto('/kulupler');
  await expect(page.locator('main#main')).toBeVisible();
  await expect(page.getByText(tr.pwa.offline.heading)).toHaveCount(0);
});
