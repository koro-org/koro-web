import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';

import { PWA_COLORS } from '@/features/pwa/theme';
import tr from '@/messages/tr.json' with { type: 'json' };

import { CLUB_ID } from './fixtures';
import { expect, loadedMain, SESSION, test } from './test';

/**
 * Tema seçici (WEB-183): Sistem · Açık · Gece. Seçim `koro_tema` çerezine yazılır; sunucu `<html data-theme>`'i ilk
 * HTML'de basar (yanıp sönme yok, betik yok), `theme-color` seçimi izler. Açık seçiliyken sistem koyu olsa da beyaz,
 * Gece seçiliyken sistem açık olsa da gece. Her test sonunda CSP ihlali yok (`test.ts` fikstürü).
 */
const T = tr.theme;
const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

async function expectNoAxeViolations(page: Page, include: string) {
  // Menü açılış/kapanış ve renk geçişleri (saydamlık) bitmeden axe ara karedeki rengi ölçer.
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((a) => a.effect?.getTiming().iterations !== Infinity)
        .map((a) => a.finished.catch(() => undefined)),
    ),
  );
  const { violations } = await new AxeBuilder({ page })
    .include(include)
    .options({ runOnly: { type: 'tag', values: AXE_TAGS } })
    .analyze();
  const blocking = violations
    .filter((v) => ['critical', 'serious', 'moderate'].includes(v.impact ?? ''))
    .map((v) => ({ rule: v.id, targets: v.nodes.slice(0, 5).map((n) => n.target.join(' ')) }));
  expect(blocking, `${include}: axe ihlali`).toEqual([]);
}

/** Tema düğmesi (adı seçimi söyler: "Tema: Gece"). */
function themeButton(page: Page) {
  return page
    .locator('header')
    .first()
    .getByRole('button', { name: new RegExp(`^${T.label}: `) });
}

async function choose(page: Page, label: string) {
  const menu = page.getByRole('menu');
  // Yenilemeden hemen sonra hidrasyon bitmeden tıklama kaybolabilir: menü açılana dek yeniden dene.
  await expect(async () => {
    if (!(await menu.isVisible())) await themeButton(page).click();
    await expect(menu).toBeVisible({ timeout: 1_000 });
  }).toPass();
  await menu.getByRole('menuitemradio', { name: label }).click();
  await expect(menu).toBeHidden();
}

const background = (page: Page) =>
  page.evaluate(() => getComputedStyle(document.body).backgroundColor);

test('site: Gece seçimi çereze yazılır, yenilemede sunucu HTML’i gece gelir; Açık sistem koyusunu ezer', async ({
  page,
  context,
}) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/');
  await loadedMain(page);
  await page.waitForLoadState('networkidle');
  await expect(page.locator('html')).not.toHaveAttribute('data-theme');
  await expect(page.locator('head meta[name="theme-color"]')).toHaveCount(2);
  await expect(themeButton(page)).toHaveAccessibleName(`${T.label}: ${T.choices.sistem}`);
  const light = await background(page);

  // Menü klavyeyle açılır, seçili öğe işaretli; açık menüde axe temiz.
  await themeButton(page).focus();
  await page.keyboard.press('Enter');
  const menu = page.getByRole('menu');
  await expect(menu.getByRole('menuitemradio', { name: T.choices.sistem })).toHaveAttribute(
    'aria-checked',
    'true',
  );
  await expectNoAxeViolations(page, '[role="menu"]');
  await page.keyboard.press('Escape');

  await choose(page, T.choices.gece);
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'gece');
  expect(await background(page)).not.toBe(light);
  const cookie = (await context.cookies()).find((c) => c.name === 'koro_tema');
  expect(cookie).toMatchObject({ value: 'gece', path: '/', sameSite: 'Lax' });
  // Çerez deposunun saati tarayıcı sürecinin gerçek saatidir, sayfanınki değil.
  // eslint-disable-next-line no-restricted-syntax
  expect(cookie!.expires - Date.now() / 1000).toBeGreaterThan(360 * 24 * 60 * 60);
  await expect(page.locator('head meta[name="theme-color"]')).toHaveCount(1);
  await expect(page.locator('head meta[name="theme-color"]')).toHaveAttribute(
    'content',
    PWA_COLORS.dark.theme,
  );

  // Sunucu HTML'i (betik çalışmadan) seçimi taşır: ilk boyamada yanıp sönme yok.
  const html = await (await page.request.get('/')).text();
  expect(html).toMatch(/<html[^>]*data-theme="gece"/);

  await page.reload();
  await loadedMain(page);
  await page.waitForLoadState('networkidle');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'gece');
  await expect(themeButton(page)).toHaveAccessibleName(`${T.label}: ${T.choices.gece}`);
  await expectNoAxeViolations(page, 'header');

  // Açık: sistem koyu olsa da beyaz.
  await page.emulateMedia({ colorScheme: 'dark' });
  await choose(page, T.choices.beyaz);
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'beyaz');
  expect(await background(page)).toBe(light);
  await page.reload();
  await loadedMain(page);
  await page.waitForLoadState('networkidle');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'beyaz');
  expect(await background(page)).toBe(light);

  // Sistem: çerez silinir, sistem koyusu geri gelir.
  await choose(page, T.choices.sistem);
  await expect(page.locator('html')).not.toHaveAttribute('data-theme');
  expect((await context.cookies()).some((c) => c.name === 'koro_tema')).toBe(false);
  expect(await background(page)).not.toBe(light);
  await expect(page.locator('head meta[name="theme-color"]')).toHaveCount(2);
});

test.describe('panel', () => {
  test.use({ signedIn: true });

  test('kulüp paneli: üst çubukta seçici; çerezli istekte sunucu gece basar', async ({
    page,
    request,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(`/kulup/${CLUB_ID}`);
    await loadedMain(page);
    await page.waitForLoadState('networkidle');
    const button = page.getByRole('button', { name: new RegExp(`^${T.label}: `) });
    await expect(button).toHaveAccessibleName(`${T.label}: ${T.choices.sistem}`);
    await button.click();
    await page.getByRole('menu').getByRole('menuitemradio', { name: T.choices.gece }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'gece');
    expect(await page.evaluate(() => document.cookie)).toContain('koro_tema=gece');
    await expectNoAxeViolations(page, 'header');

    // Sunucu HTML'i: fikstür oturum çerezini ek başlıkla verir, tarayıcı deposundaki tema çereziyle birleşmez; panel
    // isteği iki çerezle doğrudan atılır. `<html>` ve seçicinin adı ilk HTML'de gece.
    const html = await (
      await request.get(`/kulup/${CLUB_ID}`, { headers: { cookie: `${SESSION}; koro_tema=gece` } })
    ).text();
    expect(html).toMatch(/<html[^>]*data-theme="gece"/);
    expect(html).toContain(`aria-label="${T.label}: ${T.choices.gece}"`);
  });
});
