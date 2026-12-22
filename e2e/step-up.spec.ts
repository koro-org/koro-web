import type { BrowserContext, Page, Route } from '@playwright/test';

import tr from '@/messages/tr.json' with { type: 'json' };

import { COMPANY_ID, MFA_SETUP_SESSION_VALUE, MFA_VERIFY_SESSION_VALUE } from './fixtures';
import { expect, loadedMain, test } from './test';

/**
 * Ek doğrulama penceresi (WEB-004, WEB-193): kod formu sayfayla değil, pencere açılınca iner (WEB-214). İnemezse istek
 * doğrulanmadan yinelenmez, pencere kapatılabilir; indiğinde akış ve odak formun sayfayla geldiği zamankiyle aynıdır.
 * Kapanınca odak pencereyi açan düğmeye döner (WEB-217).
 */
test.use({ signedIn: true, reducedMotion: 'reduce' });

const S = tr.security.stepUp;
const CHUNKS = '**/_next/static/chunks/**';
const READ_ALL = '**/api/v1/me/notifications/read-all';
const VERIFY = '**/api/v1/me/mfa/verify';
const session = (value: string) => ({ cookie: `__Host-koro_session=${value}` });

const block = (route: Route) => route.abort();
const dialogOf = (page: Page) => page.getByRole('dialog', { name: S.title, exact: true });
const retry = (page: Page) =>
  dialogOf(page).getByRole('button', { name: tr.appShell.actions.retry, exact: true });

/** Bildirimler sayfasında "Tümünü okundu say": Go doğrulama bitene dek `authz.mfa_required` der. */
async function openStepUp(page: Page, onChunk: (route: Route) => Promise<void>) {
  const seen = { chunks: 0, action: 0, verify: 0 };
  await page.route(READ_ALL, (route) => {
    seen.action += 1;
    return seen.verify > 0
      ? route.fulfill({ status: 204 })
      : route.fulfill({
          status: 403,
          contentType: 'application/problem+json',
          body: JSON.stringify({ code: 'authz.mfa_required', status: 403 }),
        });
  });
  await page.route(VERIFY, (route) => {
    seen.verify += 1;
    return route.fallback();
  });
  await page.goto('/bildirimler');
  await loadedMain(page);
  await page.waitForLoadState('networkidle');
  await page.route(CHUNKS, (route) => {
    seen.chunks += 1;
    return onChunk(route);
  });
  const button = page.getByRole('button', { name: tr.notifications.markAllRead, exact: true });
  await button.press('Enter');
  await expect(dialogOf(page)).toBeVisible();
  return { seen, button };
}

const failed = (page: Page) =>
  expect(dialogOf(page).getByRole('alert')).toContainText(tr.errors.network);

async function verify(page: Page) {
  // Başlıktan sonraki ilk durak kod alanı.
  await page.keyboard.press('Tab');
  await expect(dialogOf(page).getByLabel(S.code)).toBeFocused();
  await page.keyboard.type('123456');
  await page.keyboard.press('Enter');
  await expect(dialogOf(page)).toHaveCount(0);
}

test('form açılınca iner: odak başlıkta, pencere yerinde; doğrulanınca istek bir kez yinelenir', async ({
  page,
}) => {
  for (const width of [360, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    let release = () => {};
    const arrived = new Promise<void>((resolve) => (release = resolve));
    // Form parçası, yükleniyor hâli ölçülene dek bekletilir.
    const { seen, button } = await openStepUp(page, async (route) => {
      await arrived;
      await route.fallback();
    });
    const dialog = dialogOf(page);
    await expect(dialog.getByRole('status')).toBeVisible();
    await expect(dialog.getByRole('textbox')).toHaveCount(0);
    const title = dialog.getByRole('heading', { name: S.title });
    await expect(title).toBeFocused();
    const before = await dialog.boundingBox();
    const cancel = dialog.getByRole('button', { name: S.cancel, exact: true });
    const cancelBefore = await cancel.boundingBox();

    release();
    await expect(dialog.getByRole('button', { name: S.submit, exact: true })).toBeEnabled();
    expect(seen.chunks, 'form sayfayla inmemiş').toBeGreaterThan(0);
    await expect(title).toBeFocused();
    expect(await dialog.boundingBox(), `${width} px: pencere`).toEqual(before);
    expect(await cancel.boundingBox(), `${width} px: Vazgeç`).toEqual(cancelBefore);

    expect(seen).toMatchObject({ action: 1, verify: 0 });
    await verify(page);
    await expect.poll(() => seen).toMatchObject({ action: 2, verify: 1 });
    await expect(button).toBeFocused();
    await page.unrouteAll();
  }
});

test('form inemezse hata ve "Tekrar dene"; inince aynı akış', async ({ page }) => {
  const { seen } = await openStepUp(page, block);
  await failed(page);
  await expect(dialogOf(page).getByRole('heading', { name: S.title })).toBeFocused();
  await expect(dialogOf(page).getByRole('textbox')).toHaveCount(0);

  // Yine inemez: hata yenilenir, istek gitmez.
  const tried = seen.chunks;
  await retry(page).press('Enter');
  await expect.poll(() => seen.chunks).toBeGreaterThan(tried);
  await failed(page);
  expect(seen).toMatchObject({ action: 1, verify: 0 });

  await page.unroute(CHUNKS);
  await retry(page).press('Enter');
  await expect(dialogOf(page).getByLabel(S.code)).toBeVisible();
  await expect(dialogOf(page).getByRole('alert')).toHaveCount(0);
  await verify(page);
  await expect.poll(() => seen).toMatchObject({ action: 2, verify: 1 });
});

/** Pencereyi kapatmanın vazgeçme sayılan her yolu. */
const CLOSE = [
  ['Vazgeç', (page: Page) => dialogOf(page).getByRole('button', { name: S.cancel }).press('Enter')],
  [
    'Kapat',
    (page: Page) => dialogOf(page).getByRole('button', { name: tr.ui.close }).press('Enter'),
  ],
  ['Escape', (page: Page) => page.keyboard.press('Escape')],
  ['dışarı tıklama', (page: Page) => page.mouse.click(5, 5)],
] as const;

for (const [name, close] of CLOSE) {
  test(`form inemezken ${name}: ilk hata görünür, istek yinelenmez`, async ({ page }) => {
    const { seen, button } = await openStepUp(page, block);
    await failed(page);
    await close(page);
    await expect(dialogOf(page)).toHaveCount(0);
    await expect(page.locator('main').getByRole('alert')).toContainText(
      tr.errors.authz.mfa_required,
    );
    // Bekleyen istek bitti: düğme yeniden basılabilir.
    await expect(button).not.toHaveAttribute('aria-disabled', 'true');
    await expect(button).toBeFocused();
    expect(seen).toMatchObject({ action: 1, verify: 0 });

    // Yeniden denenince form yine istenir; doğrulama atlanmaz.
    await page.unroute(CHUNKS);
    await button.press('Enter');
    await expect(dialogOf(page).getByLabel(S.code)).toBeVisible();
    expect(seen).toMatchObject({ action: 2, verify: 0 });
    await verify(page);
    await expect.poll(() => seen).toMatchObject({ action: 3, verify: 1 });
  });
}

for (const [name, close] of CLOSE) {
  test(`form inmişken ${name}: odak açan düğmede`, async ({ page }) => {
    const { seen, button } = await openStepUp(page, (route) => route.fallback());
    await expect(dialogOf(page).getByLabel(S.code)).toBeVisible();
    await close(page);
    await expect(dialogOf(page)).toHaveCount(0);
    await expect(button).toBeFocused();
    expect(seen).toMatchObject({ action: 1, verify: 0 });
  });
}

test('açan düğme o sırada devre dışıysa odak `body`’ye düşmez, sayfanın içeriğine gider', async ({
  page,
}) => {
  await openStepUp(page, (route) => route.fallback());
  // Pencere açıkken sayfa ekran okuyucudan gizli; düğme rolüyle ancak böyle bulunur.
  await page
    .getByRole('button', {
      name: tr.notifications.markAllRead,
      exact: true,
      includeHidden: true,
    })
    .evaluate((el: HTMLButtonElement) => (el.disabled = true));
  await page.keyboard.press('Escape');
  await expect(dialogOf(page)).toHaveCount(0);
  await expect(page.locator('main#main')).toBeFocused();
});

test('odak Vazgeç’teyken form gelirse odak pencerede kalır', async ({ page }) => {
  await openStepUp(page, block);
  await failed(page);
  const dialog = dialogOf(page);
  await dialog.getByRole('button', { name: S.cancel }).focus();
  await page.unroute(CHUNKS);
  await retry(page).dispatchEvent('click');
  await expect(dialog.getByLabel(S.code)).toBeVisible();
  expect(await dialog.evaluate((el) => el.contains(document.activeElement))).toBe(true);
});

test('panel uyarısından açılan pencere: form inemezse vazgeçilir, uyarı yerinde kalır', async ({
  page,
  context,
}) => {
  await context.setExtraHTTPHeaders(session(MFA_VERIFY_SESSION_VALUE));
  await page.goto(`/sirket/${COMPANY_ID}/uyeler`);
  const main = await loadedMain(page);
  await page.waitForLoadState('networkidle');
  await page.route(CHUNKS, (route) => route.abort());
  const open = main.getByRole('button', { name: tr.org.forbidden.stepUp, exact: true });
  await open.press('Enter');
  await failed(page);
  await page.keyboard.press('Escape');
  await expect(dialogOf(page)).toHaveCount(0);
  await expect(open).toBeFocused();

  await page.unroute(CHUNKS);
  await open.press('Enter');
  await expect(dialogOf(page).getByLabel(S.code)).toBeVisible();
});

/** Doğrulama uygulaması kurulu olmayan hesapla "Tümünü okundu say": kod yerine kurulum bağlantısı. */
async function openSetup(page: Page, context: BrowserContext) {
  await context.setExtraHTTPHeaders(session(MFA_SETUP_SESSION_VALUE));
  await page.route(READ_ALL, (route) =>
    route.fulfill({
      status: 403,
      contentType: 'application/problem+json',
      body: JSON.stringify({ code: 'authz.mfa_required', status: 403 }),
    }),
  );
  await page.goto('/bildirimler');
  await loadedMain(page);
  await page.waitForLoadState('networkidle');
  const button = page.getByRole('button', { name: tr.notifications.markAllRead, exact: true });
  const dialog = page.getByRole('dialog', { name: S.setupTitle, exact: true });
  return { button, dialog, link: dialog.getByRole('link', { name: S.setup, exact: true }) };
}

test('uygulaması kurulu olmayan hesap: kurulum bağlantısı form indirmeden görünür', async ({
  page,
  context,
}) => {
  const { button, dialog, link } = await openSetup(page, context);
  await page.route(CHUNKS, (route) => route.abort());
  await button.press('Enter');
  await expect(link).toHaveAttribute('href', /\/ayarlar\/guvenlik$/);
  await expect(dialog.getByRole('alert')).toHaveCount(0);
  await dialog.getByRole('button', { name: S.cancel, exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.locator('main').getByRole('alert')).toContainText(tr.errors.authz.mfa_required);
  await expect(button).toBeFocused();
});

test('kurulum bağlantısı pencereyi kapatır; odak yeni sayfada, açan düğmede değil', async ({
  page,
  context,
}) => {
  const { button, dialog, link } = await openSetup(page, context);
  await button.press('Enter');
  await link.press('Enter');
  await expect(page).toHaveURL(/\/ayarlar\/guvenlik$/);
  // Önceki sayfa DOM'da gizli durur.
  await expect(page.locator('main#main:not([aria-busy="true"]):visible')).toBeVisible();
  await expect(dialog).toHaveCount(0);
  // Sıradan bir bağlantıyla gelinmiş gibi: odak belgenin başında, ilk durak "İçeriğe geç".
  expect(await page.evaluate(() => document.activeElement?.tagName)).toBe('BODY');
  await page.keyboard.press('Tab');
  await expect(
    page.getByRole('link', { name: tr.common.skipToContent, exact: true }),
  ).toBeFocused();

  // Bekleyen istek "doğrulanmadı" ile bitti: geri gelince hata yerinde, düğme basılabilir.
  await page.goBack();
  await expect(page.locator('main:visible').getByRole('alert')).toContainText(
    tr.errors.authz.mfa_required,
  );
  await expect(button).not.toHaveAttribute('aria-disabled', 'true');
  await expect(dialog).toHaveCount(0);
});
