import type { Page } from '@playwright/test';

import { expectNoShift, firstPaint, recordShifts, whileHeld } from './layout-shift';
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

const top = (page: Page, selector: string) =>
  page
    .locator(selector)
    .first()
    .evaluate((el) => el.getBoundingClientRect().top);

for (const viewport of VIEWPORTS) {
  for (const { path, api, card, query } of LISTS) {
    test(`${path} yüklenirken kaymaz (${viewport.width} px)`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await recordShifts(page);
      let skeletonTop = 0;
      await whileHeld(page, api, async (key) => {
        await page.goto(`${path}?${query?.(key) ?? `sonraki=${key}`}`, { waitUntil: 'commit' });
        await expect(page.locator(SKELETON).first()).toBeVisible();
        await firstPaint(page);
        skeletonTop = await top(page, SKELETON);
      });
      await expect(page.locator(SKELETON)).toHaveCount(0);
      await loadedMain(page);
      await expect(page.getByRole('contentinfo')).toBeVisible();
      await expectNoShift(page);
      if (card) {
        expect(
          Math.abs((await top(page, card)) - skeletonTop),
          'liste iskeletin yerinde',
        ).toBeLessThan(2);
      }
    });
  }
}
