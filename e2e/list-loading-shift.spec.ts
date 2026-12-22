import { randomUUID } from 'node:crypto';

import type { Page } from '@playwright/test';

import { MOCK_API_PORT } from './global-setup';
import { expect, loadedMain, test } from './test';

/**
 * WEB-211: liste sayfası yüklenirken altlık kaymaz. Sonucun uzunluğu iskelet çizilirken bilinmez; altlık iskeletin
 * altında dururken kısa sonuç gelince görünüm dışından ekrana sıçrıyordu (CLS mobilde 0,22–0,34). İskelet süzgecin
 * yerini de tutar: kartlar gerçek listeyle aynı yerde başlar.
 *
 * Yarış zamana bırakılmaz: Go yanıtı iskelet ekrana çizilene dek bekletilir. Anahtar imleçte (`?sonraki=`) taşınır:
 * arama metni "Etkinlikler | Kulüpler" satırını açar, imleç sayfanın düzenini değiştirmez.
 */
type List = {
  path: string;
  /** Bekletilen Go yolunun parçası. */
  api: string;
  query?: (key: string) => string;
  /** Gerçek listenin kartı: iskeletin ilk kartıyla aynı yerde başlar. */
  card?: string;
};
const LISTS: readonly List[] = [
  { path: '/kulupler', api: '/clubs', card: '[data-slot="kulup-liste-karti"]' },
  { path: '/universiteler', api: '/universities', card: '[data-slot="universite-karti"]' },
  // Kart yeri ölçülmez: şehir süzgeci taklitte yok (şirketlerin şehri yok), iskelet yerini tutar.
  { path: '/sirketler', api: '/companies' },
  // Etkinliksiz gün: boş sonuç iskeletten kısa. Liste sayfanın içindeki `<Suspense>`'te.
  {
    path: '/etkinlikler',
    api: '/events',
    query: (key) => `ara=${key}&baslangic=2030-01-01&bitis=2030-01-02`,
  },
];
const SKELETON = 'main [data-slot="iskelet"]';
const VIEWPORTS = [
  { width: 412, height: 823 }, // Lighthouse mobil
  { width: 1280, height: 900 },
];

type Shift = PerformanceEntry & {
  value: number;
  sources: { node: Node | null; previousRect: DOMRect; currentRect: DOMRect }[];
};
type Probe = Window & { __kayma: { value: number; sources: string[] }[] };

const top = (page: Page, selector: string) =>
  page
    .locator(selector)
    .first()
    .evaluate((el) => el.getBoundingClientRect().top);

/** Son yerleşimin çizilip kayma kaydının teslim edilmesi: iki kare. */
const painted = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(resolve))),
      ),
  );

for (const viewport of VIEWPORTS) {
  for (const { path, api, card, query } of LISTS) {
    test(`${path} yüklenirken kaymaz (${viewport.width} px)`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.addInitScript(() => {
        const probe = window as unknown as Probe;
        probe.__kayma = [];
        new PerformanceObserver((list) => {
          for (const { value, sources } of list.getEntries() as Shift[]) {
            probe.__kayma.push({
              value,
              sources: sources.map(
                ({ node, previousRect: from, currentRect: to }) =>
                  `${node?.nodeName}: ${from.top}+${from.height} → ${to.top}+${to.height}`,
              ),
            });
          }
        }).observe({ type: 'layout-shift', buffered: true });
      });

      const key = `bekle-${randomUUID()}`;
      const hold = `http://127.0.0.1:${MOCK_API_PORT}/__fixtures/hold/${key}`;
      expect((await page.request.put(`${hold}?path=${api}`)).status()).toBe(204);
      let skeletonTop: number;
      try {
        await page.goto(`${path}?${query?.(key) ?? `sonraki=${key}`}`, { waitUntil: 'commit' });
        await expect(page.locator(SKELETON).first()).toBeVisible();
        await page.waitForFunction(
          () => performance.getEntriesByName('first-contentful-paint').length > 0,
        );
        await page.evaluate(() => document.fonts.ready);
        await painted(page);
        skeletonTop = await top(page, SKELETON);
      } finally {
        await page.request.delete(hold);
      }
      await expect(page.locator(SKELETON)).toHaveCount(0);
      await loadedMain(page);
      await expect(page.getByRole('contentinfo')).toBeVisible();
      await painted(page);

      const shifts = await page.evaluate(() => (window as unknown as Probe).__kayma);
      const total = shifts.reduce((sum, { value }) => sum + value, 0);
      expect(total, JSON.stringify(shifts, null, 1)).toBeLessThan(0.05);
      if (card) {
        expect(
          Math.abs((await top(page, card)) - skeletonTop),
          'liste iskeletin yerinde',
        ).toBeLessThan(2);
      }
    });
  }
}
