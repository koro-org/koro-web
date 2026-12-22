import type { Browser, Page } from '@playwright/test';

import tr from '@/messages/tr.json' with { type: 'json' };

import { DISPATCH_COMPLETED_ID } from './dispatches';
import { CLUB_ID, COMPANY_ID } from './fixtures';
import { whileHeld } from './layout-shift';
import { expect, loadedMain, SESSION, test } from './test';

/**
 * WEB-220: JavaScript'siz okur panel sayfasının tamamını görür. Go'nun yanıtı (`api`) iskelet tarayıcıya gidene dek
 * bekletilir: React içeriği ancak o zaman geç gelen parça olarak yazar (yanıt hızlıysa yerinde yazar, kusur görünmez).
 * Eskiden gelmemiş her satır belgenin sonunda gizli kalıyordu: ör. duyurular tablosunda 12 bağlantı ve ad, "Kapat".
 *
 * Seçiciler React'in akış imlerine bakar: `B:` yedeği gösterilen sınır, `P:` parçanın yer tutucusu, `S:` sona eklenen
 * gizli içerik. React bunları değiştirirse ilk beklenti (`B:`) düşer.
 */
const ROOT = `/sirket/${COMPANY_ID}`;
const PAGES: readonly { path: string; api: string; name?: string }[] = [
  { path: `${ROOT}/duyurular?gonderim=${DISPATCH_COMPLETED_ID}`, api: '/dispatches' },
  { path: `${ROOT}/duyurular`, api: '/posts' },
  { path: `${ROOT}/etkinlikler/takip`, api: '/pipeline' },
  { path: `${ROOT}/sonuclar`, api: '/stats' },
  { path: ROOT, api: '/home' },
  { path: `/kulup/${CLUB_ID}`, api: '/stats' },
  { path: '/biletler', api: '/me/registrations' },
  { path: '/kuluplerim', api: '/me/follows' },
  { path: '/panel', api: '/me/registrations' },
];

const PARTS = 'body > :is([id^="S:"], :has(> [id^="S:"], > tbody > [id^="S:"]))';

const cookie = (key = '') => ({ cookie: key ? `${SESSION}-${key}` : SESSION });

/** Geç gelen içerikle açılmış JavaScript'siz sayfa. */
async function openWithoutScript(
  browser: Browser,
  baseURL: string | undefined,
  { path, api }: { path: string; api: string },
  width: number,
  run: (page: Page) => Promise<void>,
) {
  const context = await browser.newContext({
    baseURL,
    javaScriptEnabled: false,
    viewport: { width, height: 900 },
  });
  try {
    const page = await context.newPage();
    await whileHeld(page, api, async (key) => {
      await context.setExtraHTTPHeaders(cookie(key));
      await page.goto(path, { waitUntil: 'commit' });
      await expect(page.locator('template[id^="B:"]').first()).toBeAttached();
    });
    await page.waitForLoadState('load');
    await run(page);
  } finally {
    await context.close();
  }
}

/** Görünen bağlantılar ve tablo/liste satırları; aynı satır iki kez geçebilir. */
const contentOf = (page: Page) =>
  page.evaluate(() => {
    const shown = (el: Element) => el.checkVisibility({ visibilityProperty: true });
    const text = (el: Element) =>
      (el as HTMLElement).innerText
        .replace(/\s+/g, ' ')
        // Taklidin saati istek anına göredir; iki sayfa farklı dakikada okunabilir.
        .replace(/\b\d{2}:\d{2}\b/g, 'SS:DD')
        .trim();
    const all = (selector: string) => [...document.querySelectorAll(selector)].filter(shown);
    return {
      links: all('main a[href], [id^="S:"] a[href]').map(
        (a) => `${text(a)} → ${a.getAttribute('href')}`,
      ),
      rows: all('main :is(tr, li, h1, h2, h3), [id^="S:"] :is(tr, li, h1, h2, h3)').map(text),
    };
  });

for (const entry of PAGES) {
  const label = entry.path.replace(/[0-9a-f-]{36}/g, '…');
  test(`${label}: içeriğin tamamı görünür`, async ({ page, browser, baseURL }) => {
    await page.context().setExtraHTTPHeaders(cookie());
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(entry.path);
    await loadedMain(page);
    // Geç gelen parçaların hepsi yerine kondu.
    await expect(page.locator(PARTS)).toHaveCount(0);
    const expected = await contentOf(page);
    expect(expected.rows.length).toBeGreaterThan(0);

    await openWithoutScript(browser, baseURL, entry, 1280, async (plain) => {
      await expect(plain.locator('template[id^="P:"]'), 'yerine konmamış parça').toHaveCount(0);
      const streamed = plain.locator(PARTS);
      expect(await streamed.count()).toBeGreaterThan(0);
      for (const part of await streamed.all()) await expect(part).toBeVisible();
      await expect(plain.locator('main[aria-busy="true"]:visible')).toHaveCount(0);
      const actual = await contentOf(plain);
      expect(actual.links).toEqual(expect.arrayContaining(expected.links));
      expect(actual.rows).toEqual(expect.arrayContaining(expected.rows));
    });
  });
}

for (const width of [390, 1280]) {
  test(`sayfa kabuğun içinde açılır (${width} px)`, async ({ browser, baseURL }) => {
    const { path, api } = PAGES[0]!;
    await openWithoutScript(browser, baseURL, { path, api }, width, async (page) => {
      const box = async (selector: string) => (await page.locator(selector).boundingBox())!;
      const main = await box('main:not([aria-busy="true"])');
      const bar = await box('[data-density="panel"] header');
      expect(main.y).toBeGreaterThanOrEqual(bar.y + bar.height);
      expect(main.y - (bar.y + bar.height)).toBeLessThan(80);
      expect(main.x + main.width).toBeLessThanOrEqual(width);
      if (width >= 1024) {
        const menu = await box('[data-density="panel"] aside');
        expect(main.x).toBeGreaterThanOrEqual(menu.x + menu.width);
      }
      const region = page.getByRole('region', { name: tr.outreach.detail.baslik, exact: true });
      await expect(
        region.getByRole('link', { name: tr.outreach.detail.kapat, exact: true }),
      ).toBeVisible();
    });
  });
}

test('kişisel alanda sayfa altlığın üstünde açılır', async ({ browser, baseURL }) => {
  const entry = PAGES.find(({ path }) => path === '/biletler')!;
  await openWithoutScript(browser, baseURL, entry, 1280, async (page) => {
    const main = (await page.locator('main:not([aria-busy="true"])').boundingBox())!;
    const footer = (await page.getByRole('contentinfo').boundingBox())!;
    expect(footer.y).toBeGreaterThanOrEqual(main.y + main.height);
  });
});
