import type { Locator, Page } from '@playwright/test';

import { expect, loadedMain, SESSION, test } from './test';

/**
 * Üst çubuğa yaslanan parçalar çubuğun altında kalmaz (WEB-234). Çubuk dar ekranda oturuma ve yazının genişliğine göre
 * iki ya da üç satırdır; `--ust-cubuk-yukseklik` her durumda çizilen yükseklikle aynı olmalı.
 */
const WIDTHS = [320, 344, 360, 375, 381, 382, 390, 768, 1023, 1024, 1440];

/** Çubuğun çizilen yüksekliği ve değişkenin aynı sayfadaki piksel karşılığı. */
const barHeights = (page: Page) =>
  page.evaluate(() => {
    const probe = document.createElement('div');
    probe.style.cssText = 'position:absolute;height:var(--ust-cubuk-yukseklik)';
    document.body.append(probe);
    const token = probe.getBoundingClientRect().height;
    probe.remove();
    return { bar: document.querySelector('header')!.getBoundingClientRect().height, token };
  });

/**
 * Öğenin üst kenarı, üstünde duran katmanın (`above`) alt kenarından kaç piksel aşağıda (eksi: altında kalmış) ve o
 * kenar ekranda öğenin kendisi mi? Nokta 8 px içeriden alınır: çubuktaki sekme listesinin saydam iç boşluğu çubuğun
 * 6 px altına taşar, çizimi örtmez.
 */
const topEdge = async (target: Locator, above: Locator) => {
  const bottom = await above.evaluate((el) => el.getBoundingClientRect().bottom);
  return target.evaluate((el, bottom) => {
    const box = el.getBoundingClientRect();
    const at = document.elementFromPoint(box.left + box.width / 2, box.top + 8);
    return { gap: Math.round(box.top - bottom), visible: at !== null && el.contains(at) };
  }, bottom);
};

for (const signedIn of [false, true]) {
  test.describe(signedIn ? 'oturumlu' : 'oturumsuz', () => {
    test.use({ signedIn });

    /** Oturum okununca gelen çubuk (`PublicHeader` yedeği değil). */
    const settled = async (page: Page, prefix: string) => {
      await loadedMain(page);
      const bar = page.getByRole('banner');
      if (signedIn) await expect(bar.locator('[aria-haspopup="menu"]')).toHaveCount(2);
      else
        await expect(bar.locator(`a[href="${prefix}/giris"]`)).toHaveCSS('pointer-events', 'auto');
      await page.evaluate(() => document.fonts.ready);
    };

    for (const prefix of ['', '/en']) {
      test(`${prefix || '/tr'}: değişken çubuğun yüksekliğidir`, async ({ page }) => {
        await page.goto(`${prefix}/etkinlikler`);
        await settled(page, prefix);
        for (const width of WIDTHS) {
          await page.setViewportSize({ width, height: 800 });
          const { bar, token } = await barHeights(page);
          expect.soft(token, `${width} px`).toBe(bar);
        }
      });
    }

    for (const width of [360, 390]) {
      test(`${width} px: süzgeç ve gün başlığı kaydırınca görünür kalır`, async ({ page }) => {
        await page.setViewportSize({ width, height: 740 });
        await page.goto('/etkinlikler');
        await settled(page, '');
        const filter = page.getByRole('main').locator('[data-slot="filter-bar"]');
        const day = page.locator('[data-slot="agenda-day"]').first();
        // Günün listesi süzgecin 30 px altına girer: gün başlığı yapışır, liste onu henüz yukarı itmez.
        await day.evaluate((el) => {
          const height = (selector: string) => document.querySelector(selector)!.clientHeight;
          const stuck = height('header') + height('main [data-slot="filter-bar"]');
          const list = el.parentElement!.getBoundingClientRect();
          window.scrollBy({ top: list.top - stuck + 30, behavior: 'instant' });
        });
        await expect(filter).toHaveCSS('position', 'sticky');
        // Süzgeç çubuğa, gün başlığı süzgece bitişik (en çok 1 px kenar çizgisi).
        const filterEdge = await topEdge(filter, page.getByRole('banner'));
        expect.soft(filterEdge, 'süzgeç').toEqual({ gap: 0, visible: true });
        const dayEdge = await topEdge(day, filter);
        expect.soft(dayEdge.visible, 'gün başlığı').toBe(true);
        expect.soft([0, 1], 'gün başlığı').toContain(dayEdge.gap);
      });
    }

    test('360 px: çapayla açılan bölümün başlığı çubuğun altında kalmaz', async ({ page }) => {
      await page.setViewportSize({ width: 360, height: 740 });
      await page.goto('/kaynaklar#korobot');
      await settled(page, '');
      const heading = page.locator('#korobot').getByRole('heading').first();
      await page
        .locator('#korobot')
        .evaluate((el) => el.scrollIntoView({ block: 'start', behavior: 'instant' }));
      const edge = await topEdge(heading, page.getByRole('banner'));
      expect(edge.visible).toBe(true);
      expect(edge.gap).toBeGreaterThanOrEqual(0);
    });
  });
}

test('betik kapalıyken oturumlu okurda da değişken görünen çubuğun yüksekliğidir', async ({
  browser,
  baseURL,
}) => {
  const context = await browser.newContext({
    baseURL,
    javaScriptEnabled: false,
    viewport: { width: 375, height: 740 },
    extraHTTPHeaders: { cookie: SESSION },
  });
  try {
    const page = await context.newPage();
    await page.goto('/etkinlikler');
    // Belgede iki çubuk var: görünen oturumsuz yedek (bu genişlikte iki satır) ve yerine konmayı bekleyen gizli
    // oturumlu çubuk (üç satır olurdu).
    await expect(page.locator('header[data-ust-cubuk="oturumlu"]')).toBeHidden();
    const { bar, token } = await barHeights(page);
    expect(bar).toBeGreaterThan(0);
    expect(token).toBe(bar);
  } finally {
    await context.close();
  }
});
