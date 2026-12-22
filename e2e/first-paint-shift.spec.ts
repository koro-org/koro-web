import type { Page } from '@playwright/test';

import tr from '@/messages/tr.json' with { type: 'json' };

import { CLUB_ID, COMPANY_ID, UNIVERSITY_ID } from './fixtures';
import { expectNoShift, firstPaint, recordShifts, whileHeld } from './layout-shift';
import { EVENT_KEY } from './routes';
import { expect, loadedMain, SESSION, test } from './test';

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

/**
 * WEB-214: oturumlu giriş sayfaları açılırken kaymaz. `hold`: bu Go okuması, `early` ekrana çizilene dek bekletilir
 * (sayfanın kalanı ondan sonra gelir). Eskiden `/panel`'de özet kartlarının satırları gelince altındaki her şey aşağı
 * iniyordu (1280 px'te 0,42); daraltılmış menü kurum ve yönetim panelinde geniş çizilip hidrasyonda daralıyordu
 * (0,12–0,16).
 */
type Panel = {
  path: string;
  hold?: { api: string; early: string };
  /** Kayan bölüm ekranda olsun diye yüksek görünüm. */
  height?: number;
};
const PANELS: readonly Panel[] = [
  { path: '/panel', hold: { api: '/me/registrations', early: '#summary-registrations' } },
  {
    path: '/panel',
    hold: { api: '/me/recommendations', early: '#dashboard-account' },
    height: 2400,
  },
  {
    path: `/kulup/${CLUB_ID}`,
    hold: { api: '/stats/', early: 'main[aria-busy="true"] h1' },
  },
  {
    path: `/sirket/${COMPANY_ID}`,
    hold: { api: '/stats/', early: 'main[aria-busy="true"] h1' },
  },
  // İkisinde bekletilecek delik yok: sayfa bütün okumaları birlikte bekler.
  { path: `/universite/${UNIVERSITY_ID}` },
  { path: '/admin' },
];

/** `[data-sirali]` kabında sırası gelmemiş bölümün animasyonu (globals.css). */
const TURN = 'koro-sirasini-bekle';

test.describe('oturumlu giriş sayfaları kaymaz (WEB-214)', () => {
  /** Bölümün sırasını bekleme süresi (globals.css) başa alınıp durdurulur: yavaş koşucuda dolmasın. */
  const holdTurns = (page: Page) =>
    page.evaluate((name) => {
      for (const animation of document.getAnimations()) {
        if (!(animation instanceof CSSAnimation) || animation.animationName !== name) continue;
        animation.pause();
        animation.currentTime = 0;
      }
    }, TURN);

  const open = async (page: Page, { path, hold }: Panel, cookie = '') => {
    await recordShifts(page);
    const visit = async (key: string) => {
      await page.context().setExtraHTTPHeaders({ cookie: `${SESSION}${key}${cookie}` });
      await page.goto(path, { waitUntil: 'commit' });
    };
    if (!hold) await visit('');
    else {
      await whileHeld(page, hold.api, async (key) => {
        await visit(`-${key}`);
        await expect(page.locator(hold.early)).toBeVisible();
        await firstPaint(page);
        await holdTurns(page);
      });
    }
    await loadedMain(page);
    await expect(page.locator('[data-uzunluk="belirsiz"]')).toHaveCount(0);
    await page.waitForLoadState('networkidle');
  };

  for (const { width, height } of [
    { width: 412, height: 823 },
    { width: 1280, height: 900 },
  ]) {
    for (const entry of PANELS) {
      const name = `${entry.path.split('/').slice(0, 2).join('/')} (${width} px${entry.hold ? `, ${entry.hold.api} geç` : ''})`;
      test(name, async ({ page }) => {
        await page.setViewportSize({ width, height: entry.height ?? height });
        await open(page, entry);
        await expectNoShift(page);
      });
    }
  }

  for (const entry of PANELS.filter(({ path }) => path !== '/panel')) {
    test(`${entry.path.split('/')[1]}: daraltılmış menü baştan dar gelir`, async ({ page }) => {
      await page.setViewportSize({ width: 1280, height: 900 });
      await page.addInitScript(() => {
        document.cookie = 'koro_panel_menu=dar; path=/';
      });
      await open(page, entry, '; koro_panel_menu=dar');
      await expect(page.locator('[data-density="panel"]').first()).toHaveAttribute(
        'data-collapsed',
        'true',
      );
      await expectNoShift(page);
    });
  }

  test('yavaş uç paneli kilitlemez: altındaki bölümler en geç 2 sn sonra görünür', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 412, height: 823 });
    await whileHeld(page, '/me/registrations', async (key) => {
      await page.context().setExtraHTTPHeaders({ cookie: `${SESSION}-${key}` });
      await page.goto('/panel', { waitUntil: 'commit' });
      const links = page.locator('nav[aria-labelledby="dashboard-links"]');
      await expect(page.locator('#summary-registrations')).toBeVisible();
      await expect(links).toHaveCSS('animation-name', TURN);
      await expect(links).toBeVisible();
      const slow = page.getByRole('region', {
        name: tr.profile.dashboard.summary.registrationsTitle,
      });
      await expect(slow.getByRole('status')).toBeVisible();
      await expect(page.getByRole('contentinfo')).toBeVisible();
    });
  });

  test('JS kapalı: sonradan gelen bölümler beklenmez, hepsi görünür', async ({
    browser,
    baseURL,
  }) => {
    const context = await browser.newContext({
      baseURL,
      javaScriptEnabled: false,
      extraHTTPHeaders: { cookie: SESSION },
    });
    try {
      const page = await context.newPage();
      await page.goto('/panel');
      await expect(page.locator('#dashboard-account')).toBeVisible();
      await expect(page.locator('#dashboard-links')).toBeVisible();
      await expect(page.getByRole('contentinfo')).toBeVisible();
    } finally {
      await context.close();
    }
  });
});
