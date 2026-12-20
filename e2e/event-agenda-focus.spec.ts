import type { Locator } from '@playwright/test';

import tr from '@/messages/tr.json' with { type: 'json' };

import { UNIVERSITY_ID } from './fixtures';
import { EVENT_KEY } from './routes';
import { expect, loadedMain, test } from './test';

test('üniversiteden gelen Hafta sonu seçimi şeritte tam görünür, odağı ve sayfayı taşımaz', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/etkinlikler?universite=${UNIVERSITY_ID}&tarih=hafta-sonu`);
  const main = await loadedMain(page);
  const weekend = main.getByRole('link', { name: tr.public.filters.dates.weekend, exact: true });
  await expect(weekend).toHaveAttribute('aria-current', 'true');
  await page.evaluate(() => document.fonts.ready);
  await expect(weekend).toBeInViewport({ ratio: 1 });
  await expect(weekend).not.toBeFocused();
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
});

/** Odak bağlantıdadır, halka ise etkinliklerde kartın, tarih satırında çipin çevresindedir. */
async function expectVisibleFocus(link: Locator) {
  await expect(link).toBeFocused();
  const result = await link.evaluate((el) => {
    const frame = el.closest('[data-agenda-title-focus]')
      ? el.parentElement!
      : (el.closest('article') ?? el);
    const style = getComputedStyle(frame);
    const ring = parseFloat(style.outlineWidth) + parseFloat(style.outlineOffset);
    const box = frame.getBoundingClientRect();
    const lines = [...el.getClientRects()];
    const titleVisible = lines.every(({ left, width, top, bottom }) =>
      [top + 1, (top + bottom) / 2, bottom - 1].every((y) =>
        el.contains(document.elementFromPoint(left + width / 2, y)),
      ),
    );
    return {
      titleVisible,
      hasRing: style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) > 0,
      ringVisible:
        box.left >= ring &&
        box.right + ring <= innerWidth &&
        box.top >= ring &&
        box.bottom + ring <= innerHeight &&
        [box.top - ring, box.bottom + ring].every((y) => {
          const at = document.elementFromPoint(box.left + box.width / 2, y);
          return (
            at &&
            !at.closest('header, [data-site-bottom-bar], [data-slot="agenda-day"]') &&
            (frame === el || !at.closest('[data-slot="filter-bar"]'))
          );
        }),
    };
  });
  expect(result).toEqual({ titleVisible: true, hasRing: true, ringVisible: true });
}

for (const { width, height, signedIn, titleOnly } of [
  { width: 360, height: 740, signedIn: false, titleOnly: false },
  { width: 320, height: 568, signedIn: true, titleOnly: false },
  { width: 640, height: 360, signedIn: true, titleOnly: true },
  { width: 1280, height: 800, signedIn: false, titleOnly: false },
] as const) {
  test.describe(`Etkinlik odağı · ${width}×${height}`, () => {
    test.use({
      viewport: { width, height },
      colorScheme: width < 640 ? 'dark' : 'light',
      signedIn,
    });

    test('Tab ve Shift+Tab hem tarihi hem kartı gösterir, Enter görünen etkinliği açar', async ({
      page,
    }) => {
      await page.goto('/etkinlikler');
      const main = await loadedMain(page);
      const dates = main.getByRole('group', { name: tr.public.filters.dates.label });
      const weekend = dates.getByRole('link', { name: tr.public.filters.dates.weekend });
      const cards = main.locator('[data-card-link]');
      const first = cards.first();
      await expect(first).toHaveAttribute('href', `/etkinlikler/${EVENT_KEY}`);
      if (signedIn) await expect(page.locator('[data-site-bottom-bar]')).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      await dates.getByRole('link', { name: tr.public.filters.dates.tomorrow }).focus();
      // İlk kartın başlangıcı ekranın içinde ama üst menünün arkasında.
      await first.evaluate((el) => {
        const header = document.querySelector('header')!.getBoundingClientRect();
        window.scrollBy(0, el.closest('article')!.getBoundingClientRect().top - header.height / 2);
      });
      await page.keyboard.press('Tab');
      await expectVisibleFocus(weekend);
      await page.keyboard.press('Tab');
      await expectVisibleFocus(first);
      await expect(main.locator('[data-agenda-title-focus]')).toHaveCount(titleOnly ? 1 : 0);
      await page.keyboard.press('Tab');
      await expectVisibleFocus(cards.nth(1));
      await page.keyboard.press('Shift+Tab');
      await expectVisibleFocus(first);
      await page.keyboard.press('Shift+Tab');
      await expectVisibleFocus(weekend);
      await page.keyboard.press('Tab');
      await expectVisibleFocus(first);
      const title = await first.innerText();
      await page.keyboard.press('Enter');
      await expect(page).toHaveURL(`/etkinlikler/${EVENT_KEY}`);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(title);
    });
  });
}
