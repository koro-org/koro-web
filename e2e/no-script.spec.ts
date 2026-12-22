import { randomUUID } from 'node:crypto';

import type { Browser, Page } from '@playwright/test';

import tr from '@/messages/tr.json' with { type: 'json' };

import { DISPATCH_COMPLETED_ID } from './dispatches';
import { CLUB_ID, COMPANY_ID } from './fixtures';
import { whileHeld } from './layout-shift';
import { expect, loadedMain, SESSION, test } from './test';

/**
 * WEB-220, WEB-225: JavaScript'siz okur panel ve genel sayfanın tamamını görür. Go'nun yanıtı (`api`) iskelet tarayıcıya gidene dek
 * bekletilir: React içeriği ancak o zaman geç gelen parça olarak yazar (yanıt hızlıysa yerinde yazar, kusur görünmez).
 * Eskiden gelmemiş her satır belgenin sonunda gizli kalıyordu: ör. duyurular tablosunda 12 bağlantı ve ad, "Kapat".
 *
 * Seçiciler React'in akış imlerine bakar: `B:` yedeği gösterilen sınır, `P:` parçanın yer tutucusu, `S:` sona eklenen
 * gizli içerik. React bunları değiştirirse ilk beklenti (`B:`) düşer.
 */
const ROOT = `/sirket/${COMPANY_ID}`;
type Entry = { path: string; api: string; site?: 'anonymous' | 'signedIn' };
const PAGES: readonly Entry[] = [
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

/**
 * Genel sayfalar (WEB-225). Anonim okuma önbelleklidir: her koşuda yeni bir kimlik (`KEY`) adrese girer, okuma ona göre
 * bekletilir. Ana sayfanın adresinde kimlik olmaz, orada oturumun önerileri bekletilir.
 */
const KEY = ':kimlik';
const PUBLIC_PAGES: readonly Entry[] = [
  { path: `/kulupler?sonraki=${KEY}`, api: '/clubs', site: 'anonymous' },
  { path: `/universiteler?sonraki=${KEY}`, api: '/universities', site: 'anonymous' },
  { path: `/sirketler?sonraki=${KEY}`, api: '/companies', site: 'anonymous' },
  {
    path: `/etkinlikler?ara=${KEY}&baslangic=2026-12-23&bitis=2026-12-30`,
    api: '/events',
    site: 'anonymous',
  },
  { path: `/universiteler/${KEY}`, api: '/events', site: 'anonymous' },
  { path: `/kulupler/${KEY}`, api: '/events', site: 'anonymous' },
  { path: '/', api: '/recommendations', site: 'signedIn' },
];

const BOUNDARY = 'template[id^="B:"]';
/** Genel sayfada oturum delikleri de sınırdır: içeriğin yedeği beklenir. */
const SKELETON = ':is(main[aria-busy="true"], [data-gec-yedek])';

/** İçerik parçaları: sayfa ya da bölüm (`LateSection`). Ötekiler oturum delikleridir, yedeği görünür (WEB-151). */
const CONTENT_PARTS = 'body > [id^="S:"]:has(> :is(main, [data-gec]))';
const PARTS = 'body > :is([id^="S:"], :has(> [id^="S:"], > tbody > [id^="S:"]))';

const cookie = (key = '') => ({ cookie: key ? `${SESSION}-${key}` : SESSION });

/** Geç gelen içerikle açılmış JavaScript'siz sayfa. */
async function openWithoutScript(
  browser: Browser,
  baseURL: string | undefined,
  entry: Entry,
  width: number,
  run: (page: Page) => Promise<void>,
): Promise<string> {
  const id = randomUUID();
  const path = entry.path.replace(KEY, id);
  const context = await browser.newContext({
    baseURL,
    javaScriptEnabled: false,
    viewport: { width, height: 900 },
  });
  try {
    const page = await context.newPage();
    await whileHeld(
      page,
      entry.api,
      async (key) => {
        if (entry.site !== 'anonymous') await context.setExtraHTTPHeaders(cookie(key));
        await page.goto(path, { waitUntil: 'commit' });
        await expect(
          page.locator(entry.site === 'anonymous' ? SKELETON : BOUNDARY).first(),
        ).toBeAttached();
      },
      id,
    );
    await page.waitForLoadState('load');
    await run(page);
    return path;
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

for (const entry of [...PAGES, ...PUBLIC_PAGES]) {
  const label = entry.path.replace(/[0-9a-f-]{36}/g, '…');
  test(`${label}: içeriğin tamamı görünür`, async ({ page, browser, baseURL }) => {
    // Önce JS'siz sayfa: genel sayfanın okuması önbelleğe girer, ikincisi bekletilemezdi.
    let actual!: Awaited<ReturnType<typeof contentOf>>;
    const path = await openWithoutScript(browser, baseURL, entry, 1280, async (plain) => {
      const parts = entry.site ? CONTENT_PARTS : PARTS;
      await expect(
        plain.locator(`:is(main, ${parts}) template[id^="P:"]`),
        'yerine konmamış parça',
      ).toHaveCount(0);
      expect(await plain.locator(parts).count()).toBeGreaterThan(0);
      for (const part of await plain.locator(parts).all()) {
        // Verisi olmayan bölüm boştur.
        if ((await part.textContent()) !== '') await expect(part).toBeVisible();
      }
      if (entry.site) {
        for (const hole of await plain.locator(`${PARTS}:not(${CONTENT_PARTS})`).all()) {
          await expect(hole).toBeHidden();
        }
      }
      await expect(
        plain.locator(':is(main[aria-busy="true"], [data-slot="iskelet"]):visible'),
      ).toHaveCount(0);
      actual = await contentOf(plain);
    });

    if (entry.site !== 'anonymous') await page.context().setExtraHTTPHeaders(cookie());
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(path);
    await loadedMain(page);
    // Geç gelen parçaların hepsi yerine kondu.
    await expect(page.locator(PARTS)).toHaveCount(0);
    const expected = await contentOf(page);
    expect(expected.rows.length).toBeGreaterThan(0);
    expect(actual.links).toEqual(expect.arrayContaining(expected.links));
    expect(actual.rows).toEqual(expect.arrayContaining(expected.rows));
  });
}

for (const width of [390, 1280]) {
  test(`sayfa kabuğun içinde açılır (${width} px)`, async ({ browser, baseURL }) => {
    await openWithoutScript(browser, baseURL, PAGES[0]!, width, async (page) => {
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

for (const width of [390, 1280]) {
  test(`genel sayfada geç gelen bölüm yerinde, altlığın üstünde (${width} px)`, async ({
    browser,
    baseURL,
  }) => {
    const open = (route: string, run: (page: Page) => Promise<void>) =>
      openWithoutScript(
        browser,
        baseURL,
        PUBLIC_PAGES.find(({ path }) => path.split('?')[0] === route)!,
        width,
        run,
      );
    /** Sırayla, üst üste binmeden ve ekrandan taşmadan. */
    const inOrder = async (page: Page, selectors: string[]) => {
      let end = 0;
      for (const selector of selectors) {
        const target = page.locator(selector).first();
        await expect(target).toBeVisible();
        const box = (await target.boundingBox())!;
        expect(box.y, selector).toBeGreaterThanOrEqual(end - 1);
        expect(box.x, selector).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width, selector).toBeLessThanOrEqual(width);
        end = box.y + box.height;
      }
    };
    await open('/kulupler', (page) => inOrder(page, ['header', 'main:not([aria-busy])', 'footer']));
    await open('/etkinlikler', (page) =>
      inOrder(page, ['header', 'main h1', 'main form', CONTENT_PARTS, 'footer']),
    );
    await open(`/universiteler/${KEY}`, (page) =>
      inOrder(page, [
        'header',
        'main h1',
        '[id^="S:"] [aria-labelledby="uni-yaklasan"]',
        '[aria-labelledby="uni-kulup"]',
        'footer',
      ]),
    );
    await open('/', async (page) => {
      const band = `section[aria-label="${tr.home.band.label}"]`;
      await inOrder(page, [
        'header',
        'main h1',
        '#bu-hafta',
        '[aria-labelledby="senin-icin-baslik"]',
        band,
        'footer',
      ]);
    });
  });
}
