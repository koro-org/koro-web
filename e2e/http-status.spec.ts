import tr from '@/messages/tr.json' with { type: 'json' };

import { previewOffURL } from '../playwright.config';
import { EVENT_ID, EVENT_SLUG } from './fixtures';
import { expect, SESSION, test } from './test';

/**
 * Belge isteklerinde gerçek HTTP durumu (WEB-185). cacheComponents'ta Next boş prerender kabuğunu gönderip durumu
 * 200'e sabitliyordu; `notFound()` yalnız noindex'li 404 içeriği, `permanentRedirect()` istemci yönlendirmesiydi
 * (canlıda `/bilesenler` 200 + "Sayfa bulunamadı"). Proxy belge isteğini işaretler (`lib/html-limited-bots.ts`), sayfa
 * kabuksuz çizilir: Suspense/`loading.tsx` sınırından önce verilen karar gerçek 404/308 olur. Testler Chromium'un
 * kendi belge gezinmesiyle (User-Agent'ında bot adı yok) üretim derlemesine karşı koşar.
 *
 * Next yükseltmelerinde (Renovate) ilk düşecek test budur: düzeltme belgelenmiş bir ayar değil, Next'in
 * `htmlLimitedBots` → `shouldForceDynamicPPRRender` (`next/dist/build/templates/app-page-runtime.js`) iç yoluna
 * dayanır. Kırılırsa önce bu yolun hâlâ User-Agent'a bakıp bakmadığını, yeni bir rota/başlık ayarı gelip gelmediğini
 * denetle; testi gevşetme (yumuşak 404'e dönülür, demo smoke `/bilesenler` 404 bekler).
 */
const NOT_FOUND_TITLE = tr.errorPages.notFound.title;

test.describe('gerçek 404', () => {
  for (const path of [
    '/bulunmayan-sayfa',
    '/en/bulunmayan-sayfa',
    '/etkinlikler/gecersiz-anahtar',
    '/universiteler/gecersiz-kimlik',
    '/etkinlikler/toplanan/gecersiz-kimlik',
  ]) {
    test(`${path} → 404 ve site kabuklu 404 ekranı`, async ({ page }) => {
      const response = await page.goto(path);
      expect(response?.status()).toBe(404);
      await expect(page.locator('meta[name="robots"]').first()).toHaveAttribute(
        'content',
        /noindex/,
      );
      if (!path.startsWith('/en/')) {
        await expect(page.locator('h1').first()).toHaveText(NOT_FOUND_TITLE);
      }
    });
  }

  test('bileşen önizlemesi kapalıyken /bilesenler 404 (GET ve HEAD; demo smoke)', async ({
    page,
  }) => {
    const response = await page.goto(`${previewOffURL}/bilesenler`);
    expect(response?.status()).toBe(404);
    await expect(page.locator('h1').first()).toHaveText(NOT_FOUND_TITLE);
    expect((await page.request.head(`${previewOffURL}/bilesenler`)).status()).toBe(404);
  });
});

test('var olan sayfa 200 kalır', async ({ page }) => {
  expect((await page.goto('/kulupler'))?.status()).toBe(200);
  expect((await page.goto(`/etkinlikler/${EVENT_ID}-${EVENT_SLUG}`))?.status()).toBe(200);
});

test('eksik slug kanonik etkinlik adresine gerçek 308 ile yönlenir', async ({ page }) => {
  const response = await page.request.get(`/etkinlikler/${EVENT_ID}`, { maxRedirects: 0 });
  expect(response.status()).toBe(308);
  expect(response.headers()['location']).toMatch(
    new RegExp(`/etkinlikler/${EVENT_ID}-${EVENT_SLUG}$`),
  );
});

/**
 * İşaret yalnız belge isteğine eklenir. İstemcinin prefetch'i işaretlenirse Next hazır kabuk yerine sayfanın tamamını
 * çizer (yanıtta `x-nextjs-prerender` kalmaz) ve istemci önbelleği aynı rotanın başka kaydını gösterebilir. Birim
 * testi bunu yakalayamaz: Next `RSC` başlığını proxy'den önce söker, yani denetim gerçek sunucuyla yapılır.
 */
test('istemci prefetch’i işaretlenmez: önceden çizilmiş kabuk gelir', async ({ page }) => {
  const prefetch = page.waitForResponse(
    (response) => response.request().headers()['next-router-prefetch'] === '1',
  );
  await page.goto('/kulupler');
  const response = await prefetch;
  expect(response.status()).toBe(200);
  expect(response.headers()['x-nextjs-prerender'], response.url()).toBe('1');
});

test('/favicon.ico: site simgesi, oturumdan ve dilden bağımsız (WEB-213)', async ({ request }) => {
  const visitors: Record<string, string>[] = [{}, { cookie: SESSION }, { 'accept-language': 'en' }];
  for (const headers of visitors) {
    const response = await request.get('/favicon.ico', { headers, maxRedirects: 0 });
    expect(response.status()).toBe(200);
    expect(response.headers()['content-type']).toBe('image/png');
    expect(response.headers()).not.toHaveProperty('set-cookie');
    const icon = await request.get('/pwa/icon-192.png');
    expect((await response.body()).equals(await icon.body())).toBe(true);
  }
});
