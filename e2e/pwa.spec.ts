import type { Page } from '@playwright/test';

import en from '@/messages/en.json' with { type: 'json' };
import tr from '@/messages/tr.json' with { type: 'json' };

import { expect, loadedMain, test } from './test';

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
  const main = await loadedMain(page);
  await expect(main.getByRole('heading', { level: 1 })).toHaveText(tr.clubs.listTitle);
  await expect(page.getByText(tr.pwa.offline.heading)).toHaveCount(0);
});

/**
 * Web push (WEB-058): izin istemi yalnız düğmeyle; kabulde abonelik Go'ya bildirilir, kapatınca silinir. Gerçek push
 * servisine gidilmez: `PushManager` aboneliği sayfada taklit edilir (uç nokta ve anahtarlar sabit). İzin durumu da
 * sayfada taklit edilir (`stubPermission`): başsız Chromium kabuğu bildirimi desteklemez, `grantPermissions`'a rağmen
 * `Notification.permission` "denied" kalır (CI'da görüldü); Playwright "reddedildi" durumunu da kuramaz.
 */
async function stubPermission(
  page: Page,
  initial: NotificationPermission,
  answer: NotificationPermission,
) {
  await page.addInitScript(
    ([first, reply]) => {
      let permission = first;
      const w = window as unknown as { __permissionAsked: number };
      w.__permissionAsked = 0;
      Object.defineProperty(Notification, 'permission', {
        get: () => permission,
        configurable: true,
      });
      Notification.requestPermission = async () => {
        w.__permissionAsked += 1;
        permission = reply;
        return permission;
      };
    },
    [initial, answer] as const,
  );
}
test.describe('web push', () => {
  test.use({ signedIn: true });

  test.beforeEach(async ({ context }) => {
    await context.addInitScript(() => {
      type Sub = {
        endpoint: string;
        options: { applicationServerKey: ArrayBuffer | null; userVisibleOnly: boolean };
        toJSON: () => unknown;
        unsubscribe: () => Promise<boolean>;
      };
      let current: Sub | null = null;
      const make = (key: ArrayBuffer | null): Sub => ({
        endpoint: 'https://fcm.googleapis.com/fcm/send/e2e-abonelik',
        options: { applicationServerKey: key, userVisibleOnly: true },
        toJSON: () => ({
          endpoint: 'https://fcm.googleapis.com/fcm/send/e2e-abonelik',
          expirationTime: null,
          keys: {
            p256dh:
              'BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM',
            auth: 'tBHItJI5svbpez7KI4CCXg',
          },
        }),
        unsubscribe: async () => {
          current = null;
          return true;
        },
      });
      PushManager.prototype.getSubscription = async () => current as unknown as PushSubscription;
      PushManager.prototype.subscribe = async (options?: PushSubscriptionOptionsInit) => {
        const key = options?.applicationServerKey;
        const bytes =
          key && ArrayBuffer.isView(key)
            ? new Uint8Array(key.buffer, key.byteOffset, key.byteLength).slice().buffer
            : ((key as ArrayBuffer | undefined) ?? null);
        current = make(bytes);
        return current as unknown as PushSubscription;
      };
    });
  });

  const enable = () => tr.settings.notifications.webPush.enable;
  const states = tr.settings.notifications.webPush.states;

  test('izin verilince abone olunur, Go’ya yalnız uç nokta + anahtarlar gider; kapatınca silinir', async ({
    page,
  }) => {
    await stubPermission(page, 'default', 'granted');
    await page.goto('/ayarlar/bildirimler');
    await expect(page.getByText(states.off)).toBeVisible();

    const posted = page.waitForRequest(
      (r) => r.method() === 'POST' && r.url().endsWith('/api/v1/me/web-push-subscriptions'),
    );
    await page.getByRole('button', { name: enable() }).click();
    const body = (await posted).postDataJSON();
    expect(Object.keys(body).sort()).toEqual(['endpoint', 'keys']);
    expect(Object.keys(body.keys).sort()).toEqual(['auth', 'p256dh']);
    await expect(page.getByText(states.on)).toBeVisible();
    expect(
      await page.evaluate(
        () => (window as unknown as { __permissionAsked: number }).__permissionAsked,
      ),
    ).toBe(1);

    const deleted = page.waitForRequest(
      (r) =>
        r.method() === 'DELETE' && /\/api\/v1\/me\/web-push-subscriptions\/[^/]+$/.test(r.url()),
    );
    await page.getByRole('button', { name: tr.settings.notifications.webPush.disable }).click();
    await deleted;
    await expect(page.getByText(states.off)).toBeVisible();
  });

  test('sayfa açılışında izin istenmez; ret tarayıcı ayarı yönergesini gösterir, istek gitmez', async ({
    page,
  }) => {
    await stubPermission(page, 'default', 'denied');
    const pushRequests: string[] = [];
    page.on('request', (r) => {
      if (r.url().includes('/api/v1/me/web-push-subscriptions')) pushRequests.push(r.method());
    });
    await page.goto('/ayarlar/bildirimler');
    await expect(page.getByText(states.off)).toBeVisible();
    expect(
      await page.evaluate(
        () => (window as unknown as { __permissionAsked: number }).__permissionAsked,
      ),
    ).toBe(0);

    await page.getByRole('button', { name: enable() }).click();
    await expect(page.getByText(states.denied)).toBeVisible();
    await expect(page.getByRole('button', { name: enable() })).toHaveCount(0);
    expect(pushRequests).toEqual([]);
  });
});
