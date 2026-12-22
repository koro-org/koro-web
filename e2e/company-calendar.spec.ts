import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';

import tr from '@/messages/tr.json' with { type: 'json' };

import { COMPANY_ID } from './fixtures';
import { expect, loadedMain, test } from './test';

/**
 * WEB-186 (WEB-188: veri `listCompanyCalendar`'dan, işaretlerle): şirket paneli › Etkinlikler › Takvim. Taklitte bugün "Bahar Kariyer Günü", yarın "Bilim Söyleşisi"
 * (`e2e/fixtures.ts` `eventCards`: tarih aralığına göre). Varsayılan oturum şirketin sahibi (Sponsorluk bloğu açık).
 * Ay ızgarasında klavyeyle gezinme, etkinlikten yan panel, Hafta ve Liste görünümleri, dar ekranda gün listesi; her
 * durumda axe (WCAG 2.2 AA) kritik/ciddi/orta ihlal 0.
 */
const PATH = `/sirket/${COMPANY_ID}/etkinlikler`;
const T = tr.company.calendar;
const TODAY_EVENT = 'Bahar Kariyer Günü';
const TOMORROW_EVENT = 'Bilim Söyleşisi';

test.use({ signedIn: true });

async function expectNoAxeViolations(page: Page, label: string) {
  await page.evaluate(async () => {
    const ending = document
      .getAnimations()
      .filter(
        (a) =>
          a.playState === 'running' &&
          Number.isFinite(Number(a.effect?.getComputedTiming().endTime)),
      );
    await Promise.all(ending.map((a) => a.finished.catch(() => undefined)));
  });
  // Kabuğun kurum seçicisi (geniş ekranda yan menüde) bu işten önce de `label-content-name-mismatch` veriyor
  // (görünür ad aria-label'da yok); WEB-186 kapsamı dışında, ticket notunda. Sayfanın geri kalanı denetlenir.
  const { violations } = await new AxeBuilder({ page })
    .exclude('[data-slot="popover-trigger"].min-h-10')
    .options({
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
    })
    .analyze();
  const blocking = violations
    .filter((v) => ['critical', 'serious', 'moderate'].includes(v.impact ?? ''))
    .map((v) => ({ rule: v.id, targets: v.nodes.slice(0, 5).map((n) => n.target.join(' ')) }));
  expect(blocking, `${label}: axe kritik/ciddi/orta ihlal`).toEqual([]);
}

test.describe('geniş ekran', () => {
  test.use({ viewport: { width: 1280, height: 900 } });

  test('menüde Etkinlikler; ay ızgarasında klavyeyle gezinip etkinliğin yan panelini açar', async ({
    page,
  }) => {
    await page.goto(PATH);
    const main = await loadedMain(page);
    const menu = page.getByRole('navigation', { name: tr.panel.nav, exact: true });
    await expect(
      menu.getByRole('link', { name: tr.org.nav.items.events, exact: true }),
    ).toHaveAttribute('aria-current', 'page');
    await expect(main.getByRole('heading', { level: 1, name: T.title })).toBeVisible();

    const grid = main.getByRole('grid');
    await expect(grid).toBeVisible();
    const today = grid.locator('td[aria-current="date"]');
    await expect(today.getByRole('link', { name: new RegExp(TODAY_EVENT) })).toBeVisible();
    await expectNoAxeViolations(page, 'ay');

    // Izgaraya tek sekme durağı: bugün. Sağ ok yarına, Enter günün ilk etkinliğine, Enter panel.
    await today.focus();
    await page.keyboard.press('ArrowRight');
    const day = await grid.locator('td:focus').getAttribute('data-day');
    const tomorrow = grid.locator(`td[data-day="${day}"]`);
    await expect(tomorrow).toBeFocused();
    await expect(tomorrow.getByRole('link', { name: new RegExp(TOMORROW_EVENT) })).toBeVisible();
    await page.keyboard.press('Enter');
    const link = tomorrow.getByRole('link', { name: new RegExp(TOMORROW_EVENT) });
    await expect(link).toBeFocused();
    await page.keyboard.press('Enter');

    const panel = page.getByRole('dialog', { name: TOMORROW_EVENT });
    await expect(panel).toBeVisible();
    await expect(page).toHaveURL(/secili=/);
    await expect(panel.getByRole('heading', { name: T.panel.host, exact: true })).toBeVisible();
    await expect(
      panel.getByRole('heading', { name: T.panel.sponsorship, exact: true }),
    ).toBeVisible();
    // WEB-188: takvim işareti "Sponsorsun" → Siparişler'in etkinlik süzgecine bağlantı.
    await expect(panel.getByRole('link', { name: T.panel.ordered })).toHaveAttribute(
      'href',
      /\/siparisler\?etkinlik=/,
    );
    await expect(panel.getByRole('link', { name: new RegExp(T.panel.eventPage) })).toHaveAttribute(
      'target',
      '_blank',
    );
    await expectNoAxeViolations(page, 'ay + yan panel');

    // Esc kapatır, odak açan bağlantıya döner, adres seçimsiz.
    await page.keyboard.press('Escape');
    await expect(panel).toBeHidden();
    await expect(link).toBeFocused();
    await expect(page).not.toHaveURL(/secili=/);
  });

  test('Hafta ve Liste görünümleri; adresteki seçim paneli açık getirir', async ({ page }) => {
    await page.goto(PATH);
    let main = await loadedMain(page);
    await main
      .getByRole('navigation', { name: T.viewLabel })
      .getByRole('link', { name: T.views.hafta })
      .click();
    await expect(page).toHaveURL(/gorunum=hafta/);
    main = await loadedMain(page);
    await expect(main.getByRole('heading', { level: 3, name: new RegExp(T.today) })).toBeVisible();
    await expect(main.getByRole('link', { name: TODAY_EVENT })).toBeVisible();
    await expectNoAxeViolations(page, 'hafta');

    await main
      .getByRole('navigation', { name: T.viewLabel })
      .getByRole('link', { name: T.views.liste })
      .click();
    await expect(page).toHaveURL(/gorunum=liste/);
    main = await loadedMain(page);
    // WEB-188 işaretleri (`listCompanyCalendar`): bugünkünde "Paket var", yarınkinde "Sponsorsun".
    const todayRow = main.getByRole('article').filter({ hasText: TODAY_EVENT });
    await expect(todayRow.getByText(T.marks.offerings)).toBeVisible();
    await expect(
      main.getByRole('article').filter({ hasText: TOMORROW_EVENT }).getByText(T.marks.sponsored),
    ).toBeVisible();
    await main.getByRole('link', { name: TODAY_EVENT }).click();
    await expect(page.getByRole('dialog', { name: TODAY_EVENT })).toBeVisible();
    const selected = page.url();
    await expectNoAxeViolations(page, 'liste + yan panel');

    await page.goto(selected);
    await loadedMain(page).catch(() => undefined);
    await expect(page.getByRole('dialog', { name: TODAY_EVENT })).toBeVisible();
  });
});

test('1280 px altında ay listeye döner; adlar kısalmaz (WEB-206)', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 900 });
  await page.goto(PATH);
  const main = await loadedMain(page);
  const row = main.getByRole('article').filter({ hasText: TODAY_EVENT });
  for (const width of [1024, 768, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(main.getByRole('grid')).toBeHidden();
    await expect(row).toBeVisible();
    expect(
      await row.evaluate((el) =>
        [...el.querySelectorAll('*')]
          .filter((part) => getComputedStyle(part).textOverflow === 'ellipsis')
          .map((part) => part.textContent),
      ),
      `${width} px`,
    ).toEqual([]);
  }
});

test('360 px: ay görünümü gün listesine döner, yatay kaydırma yok, panel açılır', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto(PATH);
  const main = await loadedMain(page);
  await expect(main.getByRole('grid')).toBeHidden();
  const row = main.getByRole('link', { name: TODAY_EVENT });
  await expect(row).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  await expectNoAxeViolations(page, '360 ay');
  await row.click();
  await expect(page.getByRole('dialog', { name: TODAY_EVENT })).toBeVisible();
  await expectNoAxeViolations(page, '360 yan panel');
});
