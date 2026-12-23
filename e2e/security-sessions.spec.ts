import { randomUUID } from 'node:crypto';

import AxeBuilder from '@axe-core/playwright';
import type { BrowserContext, Locator, Page } from '@playwright/test';

import tr from '@/messages/tr.json' with { type: 'json' };

import { baseURL } from '../playwright.config';
import { COMPANY_ID, MY_SESSIONS, RECORD_ID, SINGLE_SESSION_VALUE } from './fixtures';
import { MOCK_API_PORT } from './global-setup';
import { expect, loadedMain, test } from './test';

/** WEB-208 (BE-302): diğer oturumların hepsini kapatma; WEB-232 (BE-321): tek oturumu kapatma; ikinci adım değişirken eski çerezle gitmiş sayfa isteği. */
const PATH = '/ayarlar/guvenlik';
const T = tr.security.sessions;
const COOKIE = '__Host-koro_session';

const revokeButton = (page: Page) => page.getByRole('button', { name: T.revokeOthers });
const dialogOf = (page: Page) => page.getByRole('alertdialog', { name: T.revokeOthersTitle });

async function expectAccessible(page: Page) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' | ')}`)).toEqual([]);
}

/** Sayfayı, bölümün başlığı yapışkan üst çubuğun tam arkasında kalacak kadar kaydırır. */
async function hideTitleBehindHeader(page: Page) {
  const title = page.getByRole('heading', { name: T.title });
  await title.evaluate((el) => {
    const header = document.querySelector('header')!.getBoundingClientRect();
    window.scrollBy(0, el.getBoundingClientRect().bottom - header.bottom + 4);
  });
  await expectUncovered(title, false);
}

/** Öğenin üstü de altı da görünüyor mu: o noktalarda çizilen öğe kendisi (yapışkan çubuk örtmüyor, ekranda). */
async function expectUncovered(target: Locator, uncovered = true) {
  await expect
    .poll(
      () =>
        target.evaluate((el) => {
          const { left, top, bottom } = el.getBoundingClientRect();
          return [top + 1, bottom - 1].every((y) =>
            el.contains(document.elementFromPoint(left + 1, y)),
          );
        }),
      uncovered ? 'görünür, çubuğun altında değil' : 'çubuğun altında',
    )
    .toBe(uncovered);
}

/** Sonuç satırı ve odaktaki başlık görünür. */
async function expectResultInView(page: Page, text: string) {
  await expectUncovered(page.getByRole('status').getByText(text));
  await expectUncovered(page.getByRole('heading', { name: T.title }));
}

test.describe('diğer oturumların hepsini kapat', () => {
  test.use({ signedIn: true, reducedMotion: 'reduce' });

  for (const width of [360, 1440]) {
    test(`${width} px: kanıtla kapatır: liste yenilenir, sonuç duyurulur ve görünür, düğme kalkar`, async ({
      page,
      context,
    }) => {
      await page.setViewportSize({ width, height: 740 });
      await page.goto(PATH);
      await loadedMain(page);
      const items = page.getByRole('region', { name: T.title }).getByRole('article');
      await expect(items).toHaveCount(3);
      await hideTitleBehindHeader(page);
      await revokeButton(page).click();
      const dialog = dialogOf(page);
      await expect(dialog.getByText(T.revokeOthersIntro)).toBeVisible();
      await expectAccessible(page);

      const request = page.waitForRequest('**/api/v1/me/sessions/revoke-others');
      // Sayfa yenilenince Go yalnız bu oturumu döndürür.
      await context.setExtraHTTPHeaders({ cookie: `${COOKIE}=${SINGLE_SESSION_VALUE}` });
      await dialog.getByLabel(tr.security.reauth.totpCode).fill('123456');
      await dialog.getByRole('button', { name: T.revokeOthersSubmit }).click();
      expect((await request).postDataJSON()).toEqual({ reauth: { totp_code: '123456' } });

      await expect(dialog).toHaveCount(0);
      await expect(page.getByRole('status').filter({ hasText: T.revokeOthersDone })).toBeVisible();
      await expect(items).toHaveCount(1);
      await expect(revokeButton(page)).toHaveCount(0);
      await expect(page.getByRole('heading', { name: T.title })).toBeFocused();
      await expectResultInView(page, T.revokeOthersDone);
      await expectAccessible(page);
    });
  }

  test('yanlış kod: pencere açık kalır, ileti görünür, liste değişmez', async ({ page }) => {
    await page.route('**/api/v1/me/sessions/revoke-others', (route) =>
      route.fulfill({
        status: 403,
        contentType: 'application/problem+json',
        body: JSON.stringify({ code: 'identity.reauth_failed', status: 403 }),
      }),
    );
    await page.goto(PATH);
    await loadedMain(page);
    await revokeButton(page).click();
    const dialog = dialogOf(page);
    await dialog.getByLabel(tr.security.reauth.totpCode).fill('000000');
    await dialog.getByRole('button', { name: T.revokeOthersSubmit }).click();
    await expect(dialog.getByRole('alert')).toContainText(tr.errors.identity.reauth_failed);
    await expectAccessible(page);
    await dialog.getByRole('button', { name: T.revokeCancel }).click();
    await expect(revokeButton(page)).toBeFocused();
    await expect(page.getByText(T.revokeOthersDone)).toHaveCount(0);
  });

  test('tek oturum varsa düğme yok', async ({ page, context }) => {
    await context.setExtraHTTPHeaders({ cookie: `${COOKIE}=${SINGLE_SESSION_VALUE}` });
    await page.goto(PATH);
    const main = await loadedMain(page);
    await expect(main.getByText(T.currentHint)).toBeVisible();
    await expect(revokeButton(page)).toHaveCount(0);
  });
});

test.describe('tek oturumu kapat', () => {
  test.use({ signedIn: true, reducedMotion: 'reduce' });
  const REVOKE = '**/api/v1/me/sessions/*/revoke';

  const list = (page: Page) => page.getByRole('region', { name: T.title }).getByRole('article');
  const trigger = (page: Page) =>
    list(page).nth(1).getByRole('button', { name: T.revoke, exact: true });
  const refuse = (page: Page, status: number, code: string, headers = {}) =>
    page.route(REVOKE, (route) =>
      route.fulfill({
        status,
        headers,
        contentType: 'application/problem+json',
        body: JSON.stringify({ code, status }),
      }),
    );
  async function openDialog(page: Page) {
    await page.goto(PATH);
    await loadedMain(page);
    await expect(list(page)).toHaveCount(3);
    await hideTitleBehindHeader(page);
    await trigger(page).focus();
    await page.keyboard.press('Enter');
    const dialog = page.getByRole('alertdialog', { name: T.revokeTitle });
    await expect(dialog).toBeVisible();
    return dialog;
  }
  const code = (dialog: Locator) => dialog.getByLabel(tr.security.reauth.totpCode);

  for (const width of [360, 1440]) {
    test(`${width} px, klavyeyle: cihaz yazar, kanıtla kapatır, odak başlığa geçer`, async ({
      page,
      context,
    }) => {
      await page.setViewportSize({ width, height: 740 });
      const dialog = await openDialog(page);
      await expect(dialog).toContainText(MY_SESSIONS[1]!.device_label);
      await expectAccessible(page);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
        'yatay taşma',
      ).toBe(true);

      const request = page.waitForRequest(REVOKE);
      // Sayfa yenilenince Go yalnız bu oturumu döndürür.
      await context.setExtraHTTPHeaders({ cookie: `${COOKIE}=${SINGLE_SESSION_VALUE}` });
      await code(dialog).focus();
      await page.keyboard.type('123456');
      await page.keyboard.press('Enter');
      const sent = await request;
      expect(sent.method()).toBe('POST');
      expect(new URL(sent.url()).pathname).toBe(
        `/api/v1/me/sessions/${MY_SESSIONS[1]!.session_id}/revoke`,
      );
      expect(sent.postDataJSON()).toEqual({ reauth: { totp_code: '123456' } });

      await expect(dialog).toHaveCount(0);
      await expect(page.getByRole('status').filter({ hasText: T.revokeDone })).toBeVisible();
      await expect(list(page)).toHaveCount(1);
      await expect(page.getByRole('heading', { name: T.title })).toBeFocused();
      await expectResultInView(page, T.revokeDone);
      await expectAccessible(page);
    });
  }

  test('yanlış kod pencerede yazar; Escape ile vazgeçince odak düğmeye döner', async ({ page }) => {
    await refuse(page, 403, 'identity.reauth_failed');
    const dialog = await openDialog(page);
    await code(dialog).fill('000000');
    await dialog.getByRole('button', { name: T.revoke, exact: true }).click();
    await expect(dialog.getByRole('alert')).toContainText(tr.errors.identity.reauth_failed);
    await expectAccessible(page);
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(trigger(page)).toBeFocused();
  });

  test('çok istekte (429) ne kadar bekleneceği pencerede yazar', async ({ page }) => {
    await refuse(page, 429, 'rate_limited', { 'retry-after': '720' });
    const dialog = await openDialog(page);
    await code(dialog).fill('123456');
    await dialog.getByRole('button', { name: T.revoke, exact: true }).click();
    const alert = dialog.getByRole('alert');
    await expect(alert).toContainText(tr.errors.rate_limited);
    await expect(alert).toContainText('12 dk sonra tekrar dene.');
    await expect(dialog.getByRole('button', { name: T.revoke, exact: true })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    await expectAccessible(page);
  });

  test('oturum bu arada kapanmış: pencere kapanır, ileti ve yenilenen liste', async ({
    page,
    context,
  }) => {
    await refuse(page, 404, 'not_found');
    const dialog = await openDialog(page);
    await context.setExtraHTTPHeaders({ cookie: `${COOKIE}=${SINGLE_SESSION_VALUE}` });
    await code(dialog).fill('123456');
    await dialog.getByRole('button', { name: T.revoke, exact: true }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page.getByRole('status').filter({ hasText: T.revokeGone })).toBeVisible();
    await expect(list(page)).toHaveCount(1);
    await expect(page.getByRole('heading', { name: T.title })).toBeFocused();
    await expectResultInView(page, T.revokeGone);
    await expectAccessible(page);
  });
});

/**
 * Yarış zamana bırakılmaz: Go'nun yanıtı bekletilir (`/__fixtures/hold`), istek eski çerezle Go'ya varınca çerez
 * değişir, eski oturum biter ve yanıt bırakılır. Çerez depoda olmalı (`signedIn` başlığı yönlendirmede gitmez).
 */
test.describe('eski çerezle yola çıkmış sayfa isteği', () => {
  const fixture = (method: string, path: string) =>
    fetch(`http://127.0.0.1:${MOCK_API_PORT}/__fixtures/${path}`, { method });
  const setSession = (context: BrowserContext, value: string) =>
    context.addCookies([{ name: COOKIE, value, domain: 'localhost', path: '/', secure: true }]);

  /** `start`, `path` isteğini eski çerezle çıkarır; `renewed` verilirse yanıt gelmeden çerez yenilenir. */
  async function race(
    page: Page,
    context: BrowserContext,
    start: () => Promise<unknown>,
    renewed?: string,
    path = PATH,
  ) {
    const [old] = (await context.cookies(baseURL.replace('http:', 'https:'))).filter(
      (cookie) => cookie.name === COOKIE,
    );
    await fixture('PUT', `hold/${old!.value}?path=/api/v1/me`);
    try {
      const sent = page.waitForRequest((request) => {
        const url = new URL(request.url());
        return url.pathname === path && !request.headers()['next-router-prefetch'];
      });
      const started = start();
      await sent;
      // Çerezi tarayıcı istek duyurulduktan sonra ekler: araya giren yeni çerez yarışı yok eder (WEB-226). Eski çerezin
      // gittiği, istek Go'da beklerken kesindir.
      await expect
        .poll(async () => (await fixture('GET', `hold/${old!.value}`)).json(), 'Go’da bekleyen')
        .toBeGreaterThan(0);
      if (renewed) await setSession(context, renewed);
      await fixture('PUT', `end-session/${old!.value}`);
      await fixture('DELETE', `hold/${old!.value}`);
      await started;
    } finally {
      await fixture('DELETE', `hold/${old!.value}`);
    }
  }

  /** Ana çerçevenin gittiği yollar. */
  function visited(page: Page) {
    const paths: string[] = [];
    page.on('request', (request) => paths.push(new URL(request.url()).pathname));
    return paths;
  }

  const openSettings = async (page: Page, context: BrowserContext) => {
    await setSession(context, `e2e-${randomUUID()}`);
    // Üretimde her şey https'tir. Yerel http'de bu yönerge, izlenen yönlendirmeyi https'e çevirip isteği düşürür.
    await page.route('**/ayarlar/hesap', async (route) => {
      if (route.request().resourceType() !== 'document') return route.continue();
      const response = await route.fetch();
      const headers = response.headers();
      headers['content-security-policy'] = headers['content-security-policy']!.replace(
        /;\s*upgrade-insecure-requests/,
        '',
      );
      return route.fulfill({ response, headers });
    });
    await page.goto('/ayarlar/hesap');
    const main = await loadedMain(page);
    return main.locator(`a[href="${PATH}"]`).first();
  };

  test('oturum açıksa sayfa açılır, giriş görünmez', async ({ page, context }) => {
    const link = await openSettings(page, context);
    const paths = visited(page);
    await race(page, context, () => link.click(), `e2e-${randomUUID()}`);
    await expect(page.getByRole('heading', { name: T.title })).toBeVisible();
    await expect(page).toHaveURL(`${baseURL}${PATH}`);
    await expect(page.locator('main#main')).toHaveCount(1);
    expect(paths).toContain('/oturum-denetimi');
    expect(paths).not.toContain('/giris');
  });

  test('sayfa doğrudan açılırken de', async ({ page, context }) => {
    await openSettings(page, context);
    const paths = visited(page);
    await race(page, context, () => page.goto(PATH), `e2e-${randomUUID()}`);
    await expect(page.getByRole('heading', { name: T.title })).toBeVisible();
    await expect(page).toHaveURL(`${baseURL}${PATH}`);
    expect(paths).not.toContain('/giris');
  });

  test('açık sayfa yenilenirken de', async ({ page, context }) => {
    await openSettings(page, context);
    await page.goto(PATH);
    const main = await loadedMain(page);
    const paths = visited(page);
    await main.getByRole('button', { name: T.revoke, exact: true }).first().click();
    const dialog = page.getByRole('alertdialog', { name: T.revokeTitle });
    await dialog.getByLabel(tr.security.reauth.totpCode).fill('123456');
    await race(
      page,
      context,
      () => dialog.getByRole('button', { name: T.revoke, exact: true }).click(),
      `e2e-${randomUUID()}`,
    );
    await page.waitForURL(`${baseURL}${PATH}`, { waitUntil: 'load' });
    await expect.poll(() => paths).toContain('/oturum-denetimi');
    await expect(page.getByRole('heading', { name: T.title })).toBeVisible();
    expect(paths).not.toContain('/giris');
  });

  test('oturum kapatırken bu oturum kapanmışsa (401) giriş açılır', async ({ page, context }) => {
    const old = `e2e-${randomUUID()}`;
    await setSession(context, old);
    await page.goto(PATH);
    const main = await loadedMain(page);
    await main.getByRole('button', { name: T.revoke, exact: true }).first().click();
    const dialog = page.getByRole('alertdialog', { name: T.revokeTitle });
    await dialog.getByLabel(tr.security.reauth.totpCode).fill('123456');
    await page.route('**/api/v1/me/sessions/*/revoke', (route) =>
      route.fulfill({
        status: 401,
        contentType: 'application/problem+json',
        body: JSON.stringify({ code: 'unauthenticated', status: 401 }),
      }),
    );
    await fixture('PUT', `end-session/${old}`);
    await dialog.getByRole('button', { name: T.revoke, exact: true }).click();
    await expect(page).toHaveURL(`${baseURL}/giris`);
    await expect(page.getByRole('heading', { name: tr.auth.login.title, level: 1 })).toBeVisible();
  });

  test('oturum kapanmışsa giriş açılır', async ({ page, context }) => {
    const link = await openSettings(page, context);
    await race(page, context, () => link.click());
    await expect(page).toHaveURL(`${baseURL}/giris`);
    await expect(page.getByRole('heading', { name: tr.auth.login.title, level: 1 })).toBeVisible();
  });

  /** WEB-215: e-postadaki kuruluş bağlantısı; çözücü (`/bildirim-ac/…`) aynı yarışta. */
  test.describe('bildirim bağlantısı', () => {
    const APP_PATH = `/orgs/${COMPANY_ID}/orders/${RECORD_ID}`;
    const RESOLVER = `/bildirim-ac${APP_PATH}`;

    test('oturum açıksa bildirimin sayfası açılır, giriş görünmez', async ({ page, context }) => {
      await setSession(context, `e2e-${randomUUID()}`);
      const paths = visited(page);
      await race(page, context, () => page.goto(APP_PATH), `e2e-${randomUUID()}`, RESOLVER);
      await expect(page).toHaveURL(`${baseURL}/sirket/${COMPANY_ID}/siparisler/${RECORD_ID}`);
      await expect((await loadedMain(page)).locator('h1')).toBeVisible();
      expect(paths.filter((path) => path === '/oturum-denetimi')).toHaveLength(1);
      expect(paths).not.toContain('/giris');
    });

    test('oturum kapanmışsa giriş açılır, dönüş adresi bildirimin bağlantısı', async ({
      page,
      context,
    }) => {
      await setSession(context, `e2e-${randomUUID()}`);
      await race(page, context, () => page.goto(APP_PATH), undefined, RESOLVER);
      await expect(
        page.getByRole('heading', { name: tr.auth.login.title, level: 1 }),
      ).toBeVisible();
      const url = new URL(page.url());
      expect(url.pathname).toBe('/giris');
      expect([...url.searchParams]).toEqual([['next', RESOLVER]]);
    });
  });
});
