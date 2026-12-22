import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';

import en from '@/messages/en.json' with { type: 'json' };
import tr from '@/messages/tr.json' with { type: 'json' };

import { CLUB_ID } from './fixtures';
import { expect, loadedMain, test } from './test';

/**
 * Oturumun kapatılamadığı çıkış (WEB-223): sayfa ekrandan kalkar, durum söylenir, yeniden denenir; geri tuşu kişisel
 * veriyi geri getirmez. Çalışan çıkış `gate-forms.spec.ts`'te.
 */
test.use({ signedIn: true });

const SESSION = '**/api/v1/auth/sessions/current';
const NAME = 'Deniz Yılmaz';
const T = tr.auth.session.incomplete;

const heading = (page: Page, name: string = T.title) =>
  page.getByRole('heading', { level: 1, name, exact: true });

/** Next'in sayfa adı duyurucusu da `alert`'tir ve `main`'in dışındadır. */
const notice = (page: Page) => page.locator('main#main').getByRole('alert');

/** Hesap menüsünden klavyeyle çıkış. */
async function logout(page: Page, messages: typeof tr = tr) {
  const item = page.getByRole('menuitem', { name: messages.auth.session.logout, exact: true });
  await expect(async () => {
    if (!(await item.isVisible())) {
      await page
        .getByRole('banner')
        .getByRole('button', { name: messages.site.account.menu, exact: true })
        .press('Enter');
    }
    await expect(item).toBeVisible({ timeout: 1_000 });
  }).toPass();
  await item.press('Enter');
}

/** Ekranda yalnız durum var: sayfa, kabuk, menü ve sekme adı gitmiş; erişilebilir ve 360 px'e sığıyor. */
async function expectOnlyNotice(page: Page, body: string) {
  await expect(heading(page)).toBeFocused();
  await expect(page.locator('main#main')).toHaveCount(1);
  await expect(notice(page)).toHaveText(body);
  await expect(page.locator('body')).not.toContainText('Deniz');
  await expect(page.getByRole('navigation')).toHaveCount(0);
  await expect(page.getByRole('link')).toHaveCount(1); // yalnız "İçeriğe geç"
  await expect(page).toHaveTitle(T.title);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    page.viewportSize()!.width,
  );
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
    .analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' | ')}`)).toEqual([]);
}

test('bağlantı yok: durum söylenir, geri tuşu veri göstermez, yeniden deneme klavyeyle çalışır', async ({
  page,
  context,
}) => {
  await page.goto('/panel');
  await loadedMain(page);
  // İkinci sayfa yumuşak geçişle: geri tuşunda Next onu belleğinden çizerdi.
  await page.getByRole('link', { name: tr.site.bottomBar.profile, exact: true }).click();
  await page.waitForURL('**/profil');
  // Next önceki sayfayı gizli tutar: iki `main` vardır, biri görünür.
  await expect(page.locator('main#main:visible')).toContainText(NAME);
  await page.waitForLoadState('networkidle');

  await context.setOffline(true);
  await page.route(SESSION, (route) => route.abort('internetdisconnected'));
  await logout(page);
  await expectOnlyNotice(page, T.network);

  await page.evaluate(() => window.history.back());
  await page.waitForURL('**/panel');
  await expectOnlyNotice(page, T.network);
  await page.evaluate(() => window.history.forward());
  await page.waitForURL('**/profil');
  await expectOnlyNotice(page, T.network);

  await page.keyboard.press('Tab');
  const retry = page.getByRole('button', { name: T.retry });
  await expect(retry).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('status').filter({ hasText: T.stillOpen })).toBeVisible();
  await expect(retry).toBeFocused();

  await context.setOffline(false);
  let logouts = 0;
  await page.route(SESSION, (route) => {
    logouts += 1;
    return route.fulfill({ status: 204 });
  });
  await page.keyboard.press('Enter');
  await page.waitForURL('**/giris');
  expect(logouts).toBe(1);
});

test('503: önceki belgeye dönünce de durum görünür; yenileyince oturum açık görünür', async ({
  page,
}) => {
  await page.route(SESSION, (route) =>
    route.fulfill({
      status: 503,
      contentType: 'application/problem+json',
      body: JSON.stringify({ code: 'unavailable', status: 503 }),
    }),
  );
  await page.goto('/profil');
  await loadedMain(page);
  await page.goto('/panel');
  await loadedMain(page);
  await logout(page);
  await expectOnlyNotice(page, T.server);

  await page.evaluate(() => window.history.back());
  await page.waitForURL('**/profil');
  await expectOnlyNotice(page, T.server);

  await page.reload();
  await expect(await loadedMain(page)).toContainText('Deniz');
  await expect(heading(page)).toHaveCount(0);
});

test('kurum paneli: kabuk da kalkar', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.route(SESSION, (route) => route.abort());
  await page.goto(`/kulup/${CLUB_ID}`);
  await loadedMain(page);
  const item = page.getByRole('menuitem', { name: tr.panel.logout, exact: true });
  await expect(async () => {
    if (!(await item.isVisible())) await page.getByRole('button', { name: NAME }).click();
    await expect(item).toBeVisible({ timeout: 1_000 });
  }).toPass();
  await item.click();
  await expectOnlyNotice(page, T.network);
  await expect(page.locator('[data-density="panel"]')).toHaveCount(0);
});

test('İngilizce metin; başarıda dil korunur', async ({ page }) => {
  await page.route(SESSION, (route) => route.abort());
  await page.goto('/en/panel');
  await loadedMain(page);
  await logout(page, en as unknown as typeof tr);
  const T_EN = en.auth.session.incomplete;
  await expect(heading(page, T_EN.title)).toBeFocused();
  await expect(notice(page)).toHaveText(T_EN.network);
  await page.route(SESSION, (route) => route.fulfill({ status: 204 }));
  await page.getByRole('button', { name: T_EN.retry }).click();
  await page.waitForURL('**/en/giris');
});
