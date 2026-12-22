import type { Page } from '@playwright/test';

import { EVENT_KEY } from './routes';
import { expect, test } from './test';

/**
 * WEB-213: belge parça parça gelir; tarayıcı ilk parçayı çizdikten sonra gelen parça çizilmiş metni kaydırmamalı.
 * Yarış zamana bırakılmaz: belge kesilir (`before`) ya da betikler kapatılır (`<Suspense>` yedeği yerinde kalır), öğenin
 * yeri tam yüklenen sayfadakiyle karşılaştırılır.
 */
const CASES: readonly {
  name: string;
  path: string;
  /** Yeri değişmemesi gereken öğe. */
  target: string;
  /** Belge bu işaretli öğenin önünde kesilir. */
  before?: string;
}[] = [
  { name: 'ana sayfa: vitrin sayacı sonradan gelir', path: '/', target: '#bu-hafta' },
  {
    name: 'etkinlik ayrıntısı: görsel bilgiden sonra gelir',
    path: `/etkinlikler/${EVENT_KEY}`,
    target: 'main h1',
    before: 'data-slot="event-media"',
  },
];
const WIDTHS = [360, 412, 640];

const top = (page: Page, selector: string) =>
  page.locator(selector).evaluate((el) => el.getBoundingClientRect().top + window.scrollY);

for (const { name, path, target, before } of CASES) {
  test(name, async ({ page, browser, baseURL }) => {
    const context = await browser.newContext({ baseURL, javaScriptEnabled: false });
    try {
      const early = await context.newPage();
      if (before) {
        await early.route(`**${path}`, async (route) => {
          const response = await route.fetch();
          const html = await response.text();
          const at = html.indexOf(before);
          expect(at, `belgede ${before}`).toBeGreaterThan(0);
          await route.fulfill({ response, body: html.slice(0, html.lastIndexOf('<', at)) });
        });
      }
      for (const width of WIDTHS) {
        for (const p of [early, page]) await p.setViewportSize({ width, height: 823 });
        await early.goto(path);
        await page.goto(path);
        await page.waitForLoadState('networkidle');
        if (before) await expect(early.locator(`[${before}]`)).toHaveCount(0);
        await expect(page.locator(target)).toBeVisible();
        for (const p of [early, page]) await p.evaluate(() => document.fonts.ready);
        const [first, last] = [await top(early, target), await top(page, target)];
        expect(Math.abs(first - last), `${width} px: ${first} → ${last}`).toBeLessThan(1);
      }
    } finally {
      await context.close();
    }
  });
}
