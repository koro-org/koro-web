import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';

import tr from '@/messages/tr.json' with { type: 'json' };

import {
  DISPATCH_COMPLETED_ID,
  DISPATCH_FAILED_ID,
  DISPATCH_MISSING_ID,
  DISPATCH_POSTS,
  DISPATCH_SCHEDULED_ID,
} from './dispatches';
import { CLUB_ID, COMPANY_ID } from './fixtures';
import { expect, loadedMain, SESSION, test } from './test';

/**
 * Gönderim ayrıntısı çekmecesi (WEB-196, tasarım cevabı E41): duyurular listesinde ve duyuru sayfasında
 * `?gonderim=<id>`. Geri/ileri, doğrudan adres, eski adres, JS'siz okuma, iptal ve hata hâlleri.
 */
const D = tr.outreach.detail;
const LIST = `/sirket/${COMPANY_ID}/duyurular`;
const drawer = (page: Page) => page.getByRole('dialog', { name: D.baslik, exact: true });
const at = (path: string) => new RegExp(`${path.replace(/[?]/g, '\\$&')}$`);

async function expectAccessible(page: Page, label: string, role = 'dialog') {
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((a) => Number.isFinite(Number(a.effect?.getComputedTiming().endTime)))
        .map((a) => a.finished.catch(() => undefined)),
    ),
  );
  const { violations } = await new AxeBuilder({ page })
    .include(`[role="${role}"]`)
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(
    violations.map((v) => [v.id, v.nodes.map((n) => n.target.join(' '))]),
    `${label}: axe`,
  ).toEqual([]);
}

test.use({ signedIn: true });

for (const width of [1440, 390]) {
  test.describe(`${width} px`, () => {
    test.use({ viewport: { width, height: 900 } });

    test('listeden açılır; Esc, Kapat ve geri tuşu kapatır, ileri tuşu yeniden açar', async ({
      page,
    }) => {
      const list = `${LIST}?durum=published`;
      const open = `${list}&gonderim=${DISPATCH_COMPLETED_ID}`;
      await page.goto(list);
      const main = await loadedMain(page);
      const link = main
        .getByRole('row', { name: DISPATCH_POSTS[DISPATCH_COMPLETED_ID].title })
        .getByRole('link', { name: tr.outreach.statuses.completed, exact: true });
      const entries = () => page.evaluate(() => window.history.length);
      await link.click();
      await expect(drawer(page)).toBeVisible();
      await expect(page).toHaveURL(at(open));
      const opened = await entries();
      await expect(drawer(page).getByRole('button', { name: D.kapat }).first()).toBeFocused();
      await expect(
        drawer(page).getByText(DISPATCH_POSTS[DISPATCH_COMPLETED_ID].title),
      ).toBeVisible();
      await expect(drawer(page).getByText(D.izinVeren, { exact: true }).first()).toBeVisible();
      // Yatay taşma yok.
      expect(
        await drawer(page).evaluate((el) => el.scrollWidth - el.clientWidth),
      ).toBeLessThanOrEqual(0);
      await expectAccessible(page, `tamamlanan (${width})`);

      await page.keyboard.press('Escape');
      await expect(drawer(page)).toHaveCount(0);
      await expect(page).toHaveURL(at(list));
      await expect(link).toBeFocused();
      // Kapatmak geçmişe giriş eklemez: açan girişin bir öncesine döner.
      expect(await entries()).toBe(opened);
      await page.goForward();
      await expect(drawer(page)).toBeVisible();
      await page.goBack();
      await expect(drawer(page)).toHaveCount(0);
      await expect(page).toHaveURL(at(list));

      await link.click();
      await drawer(page).getByRole('button', { name: D.kapat }).first().click();
      await expect(drawer(page)).toHaveCount(0);
      await expect(page).toHaveURL(at(list));
      expect(await entries()).toBe(opened);
    });

    test('doğrudan adres açık gelir, kapatınca yerinde kapanır; "Duyuruyu gör" çekmeceyi geride bırakır', async ({
      page,
    }) => {
      const { postId, title } = DISPATCH_POSTS[DISPATCH_FAILED_ID];
      await page.goto(`${LIST}?gonderim=${DISPATCH_FAILED_ID}`);
      await loadedMain(page);
      await expect(drawer(page)).toBeVisible();
      await expect(
        drawer(page).getByText(tr.outreach.dispatch.failure, { exact: true }),
      ).toBeVisible();
      await expectAccessible(page, `başarısız (${width})`);
      const before = await page.evaluate(() => window.history.length);
      await page.keyboard.press('Escape');
      await expect(drawer(page)).toHaveCount(0);
      await expect(page).toHaveURL(at(LIST));
      expect(await page.evaluate(() => window.history.length)).toBe(before);

      await page.goto(`${LIST}?gonderim=${DISPATCH_FAILED_ID}`);
      await drawer(page).getByRole('link', { name: D.duyuruyuGor }).click();
      await expect(page).toHaveURL(at(`${LIST}/${postId}`));
      await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
      await expect(drawer(page)).toHaveCount(0);
      // Arka plan kilidi de kalkmış: sayfa yeniden tıklanabilir.
      await page.getByRole('link', { name: tr.postsManage.dispatchLink }).click();
      await expect(page).toHaveURL(at(`${LIST}/${postId}?gonderim=${DISPATCH_FAILED_ID}`));
      await expect(drawer(page)).toBeVisible();
      await expect(drawer(page).getByRole('link', { name: D.duyuruyuGor })).toHaveCount(0);
      await page.goBack();
      await expect(drawer(page)).toHaveCount(0);
      await expect(page).toHaveURL(at(`${LIST}/${postId}`));
    });
  });
}

test('planlanan gönderimi iptal et: onay penceresi çekmecenin üstünde, sonuç çekmecede', async ({
  page,
}) => {
  const { cancel, cancelTitle, cancelKeep, cancelSubmit } = tr.outreach.dispatch;
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`/kulup/${CLUB_ID}/duyurular?gonderim=${DISPATCH_SCHEDULED_ID}`);
  await loadedMain(page);
  await expectAccessible(page, 'planlanan');
  await drawer(page).getByRole('button', { name: cancel, exact: true }).click();
  const confirm = page.getByRole('alertdialog', { name: cancelTitle });
  await expect(confirm.getByRole('button', { name: cancelKeep })).toBeFocused();
  await expectAccessible(page, 'iptal onayı', 'alertdialog');
  await page.keyboard.press('Escape');
  await expect(confirm).toHaveCount(0);
  await expect(drawer(page)).toBeVisible();
  await drawer(page).getByRole('button', { name: cancel, exact: true }).click();
  await confirm.getByRole('button', { name: cancelSubmit, exact: true }).click();
  await expect(confirm).toHaveCount(0);
  await expect(
    drawer(page).getByText(tr.outreach.statuses.cancelled, { exact: true }).first(),
  ).toBeVisible();
  await expect(drawer(page).getByRole('button', { name: cancel, exact: true })).toHaveCount(0);
});

test('bulunamayan gönderim çekmecede söylenir, liste yerinde', async ({ page }) => {
  await page.goto(`${LIST}?gonderim=${DISPATCH_MISSING_ID}`);
  await loadedMain(page);
  await expect(drawer(page).getByText(D.bulunamadi, { exact: true })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('main#main table')).toBeVisible();
});

test('kulüpte de Bildirim geçmişi sekmesi yok; eski adresler listeye ve çekmecesine 308/yönlendirme', async ({
  page,
  request,
}) => {
  const headers = { cookie: SESSION };
  for (const root of [`/kulup/${CLUB_ID}`, `/sirket/${COMPANY_ID}`]) {
    for (const old of ['duyurular/gonderimler', 'dagitimlar']) {
      let location = `${root}/${old}/${DISPATCH_COMPLETED_ID}`;
      for (let hop = 0; hop < 2 && !location.includes('gonderim='); hop += 1) {
        const res = await request.get(location, { headers, maxRedirects: 0 });
        expect(res.status(), location).toBe(308);
        location = res.headers().location!;
      }
      expect(location).toMatch(at(`${root}/duyurular?gonderim=${DISPATCH_COMPLETED_ID}`));
    }
    await page.goto(`${root}/duyurular/gonderimler?sonraki=eski`);
    await expect(page).toHaveURL(at(`${root}/duyurular`));
    const strip = (await loadedMain(page)).getByRole('navigation', {
      name: tr.org.nav.items.posts,
      exact: true,
    });
    await expect(strip.getByRole('link')).toHaveText([
      tr.org.nav.tabs.posts,
      tr.org.nav.tabs.segments,
    ]);
  }
});

test.describe('JavaScript kapalı', () => {
  test.use({ javaScriptEnabled: false });

  test('gönderimin içeriği sayfada okunur, Kapat bağlantısı listeye döner', async ({ page }) => {
    await page.goto(`${LIST}?gonderim=${DISPATCH_COMPLETED_ID}`);
    const region = page.getByRole('region', { name: D.baslik, exact: true });
    await expect(region).toBeVisible();
    await expect(region.getByText(D.durum, { exact: true }).first()).toBeVisible();
    await expect(region.getByRole('link', { name: D.kapat, exact: true })).toHaveAttribute(
      'href',
      at(LIST),
    );
  });
});
