import type { BrowserContext, Page } from '@playwright/test';

import tr from '@/messages/tr.json' with { type: 'json' };
import { allNotices } from '@/test/fixtures/notices';

import { CLUB_ID, EVENT_ID } from './fixtures';
import { HTTPS_SITE, openHttpsSite } from './https-site';
import { expect, loadedMain, test } from './test';

/**
 * Sitenin çerezleri (WEB-223): HTTPS'te adları önekli ve `Secure`; eski adlı tercih kaybolmaz, ilk boyama değişmez.
 * HTTP'deki hâlleri (yerel geliştirme) `theme.spec.ts` ve `first-paint-shift.spec.ts`'te.
 */
test.beforeEach(({ context }) => openHttpsSite(context));

/** Tarayıcının deposundaki çerezler (oturum hariç), yalnız denetlenen öznitelikleriyle. */
async function stored(context: BrowserContext) {
  return (await context.cookies())
    .filter(({ name }) => name !== '__Host-koro_session')
    .map(({ name, value, path, domain, secure, sameSite }) => ({
      name,
      value,
      path,
      domain,
      secure,
      sameSite,
    }))
    .sort((a, b) => (a.name + a.path).localeCompare(b.name + b.path));
}

const siteCookie = (name: string, value: string, path = '/') => ({
  name,
  value,
  path,
  // Noktasız alan adı: `Domain` verilmemiş, alt alan adlarına gitmez.
  domain: 'koro.test',
  secure: true,
  sameSite: 'Lax',
});

const old = (name: string, value: string, path = '/') => ({
  name,
  value,
  path,
  domain: 'koro.test',
  secure: true,
  sameSite: 'Lax' as const,
});

/** `<html data-theme>`'in sayfa açılırken aldığı bütün değerler. */
async function watchTheme(page: Page) {
  await page.addInitScript(() => {
    const seen: (string | null)[] = [];
    Object.assign(window, { __temalar: seen });
    new MutationObserver(() => {
      const theme = document.documentElement?.getAttribute('data-theme') ?? null;
      if (document.documentElement && seen.at(-1) !== theme) seen.push(theme);
    }).observe(document, { attributes: true, childList: true, subtree: true });
  });
  return () => page.evaluate(() => (window as unknown as { __temalar: string[] }).__temalar);
}

test('tema: eski çerez ilk boyamada geçerli, sonra yeni ada taşınır; seçim yeni ada yazılır', async ({
  page,
  context,
}) => {
  await context.addCookies([old('koro_tema', 'gece')]);
  const themes = await watchTheme(page);
  const response = await page.goto(HTTPS_SITE);
  expect(await response!.text()).toMatch(/<html[^>]*data-theme="gece"/);
  await loadedMain(page);
  await expect.poll(() => stored(context)).toEqual([siteCookie('__Host-koro_tema', 'gece')]);
  expect(await themes()).toEqual(['gece']);

  const again = await page.reload();
  expect(await again!.text()).toMatch(/<html[^>]*data-theme="gece"/);
  await loadedMain(page);
  expect(await themes()).toEqual(['gece']);

  const menu = page.getByRole('menu');
  await expect(async () => {
    if (!(await menu.isVisible())) {
      await page.getByRole('button', { name: new RegExp(`^${tr.theme.label}: `) }).click();
    }
    await expect(menu).toBeVisible({ timeout: 1_000 });
  }).toPass();
  await menu.getByRole('menuitemradio', { name: tr.theme.choices.sistem }).click();
  await expect.poll(() => stored(context)).toEqual([]);
});

test('yan menü: eski çerezle baştan dar gelir, yeni ada taşınır, genişletince silinir', async ({
  page,
  context,
}) => {
  await context.addCookies([
    { ...old('__Host-koro_session', 'e2e-oturum'), httpOnly: true },
    old('koro_panel_menu', 'dar'),
  ]);
  await page.setViewportSize({ width: 1280, height: 900 });
  const response = await page.goto(`${HTTPS_SITE}/kulup/${CLUB_ID}`);
  expect(await response!.text()).toContain('data-collapsed="true"');
  await loadedMain(page);
  await expect.poll(() => stored(context)).toEqual([siteCookie('__Host-koro_panel_menu', 'dar')]);
  await page.getByRole('button', { name: tr.panel.expand }).click();
  await expect.poll(() => stored(context)).toEqual([]);
});

test('dil: çerez önekli ve oturumluk; eski ad taşınır, eski dil o istekte de geçerli', async ({
  page,
  context,
  request,
}) => {
  await context.addCookies([old('NEXT_LOCALE', 'tr')]);
  await page.goto(`${HTTPS_SITE}/en/etkinlikler`);
  await loadedMain(page);
  expect(await stored(context)).toEqual([siteCookie('__Host-NEXT_LOCALE', 'en')]);
  expect((await context.cookies())[0]!.expires).toBe(-1);

  const moved = await request.get('/etkinlikler', {
    headers: { cookie: 'NEXT_LOCALE=en' },
    maxRedirects: 0,
  });
  expect(moved.status()).toBe(307);
  expect(moved.headers()['location']).toMatch(/\/en\/etkinlikler$/);
  const written = moved
    .headersArray()
    .filter(({ name }) => name.toLowerCase() === 'set-cookie')
    .map(({ value }) => value);
  expect(written.some((line) => /^__Host-NEXT_LOCALE=en;.*Secure/.test(line))).toBe(true);
  expect(written.some((line) => /^NEXT_LOCALE=;.*Expires=Thu, 01 Jan 1970/.test(line))).toBe(true);
});

test('kayıt: etkinlik çerezi __Secure- önekiyle yalnız e-postanın açtığı yollarda', async ({
  page,
  context,
}) => {
  const next = `/etkinlikler/${EVENT_ID}#kayit`;
  await page.route('**/api/v1/notices/current*', (route) =>
    route.fulfill({ json: { items: allNotices } }),
  );
  await page.goto(`${HTTPS_SITE}/kayit?next=${encodeURIComponent(next)}`);
  const main = await loadedMain(page);
  const { fields, register } = tr.auth;
  await main.getByLabel(fields.email).fill('deniz@ornek.test');
  await main.getByLabel(fields.password).fill('uzun-ve-ozel-bir-parola');
  await main.getByRole('button', { name: register.continue }).click();
  await main.getByLabel(fields.firstName, { exact: true }).fill('Deniz');
  await main.getByLabel(fields.lastName, { exact: true }).fill('Örnek');
  await main.getByLabel(fields.birthDate).fill('2005-03-01');
  await main.getByRole('checkbox').first().check();
  await main.getByRole('button', { name: register.submit }).click();
  await expect(main.getByRole('heading', { name: register.doneTitle })).toBeVisible();
  expect(await stored(context)).toEqual(
    ['/dogrula', '/en/dogrula', '/en/sifre-sifirla', '/sifre-sifirla'].map((path) =>
      siteCookie('__Secure-koro_kayit_etkinligi', EVENT_ID, path),
    ),
  );
});

test('kayıt: eski adlı etkinlik çerezi doğrulamada bir kez kullanılır ve silinir', async ({
  page,
  context,
}) => {
  await context.addCookies([old('koro_kayit_etkinligi', EVENT_ID, '/dogrula')]);
  await page.route('**/api/v1/auth/email-verifications/confirm', (route) =>
    route.fulfill({ status: 204 }),
  );
  await page.goto(`${HTTPS_SITE}/dogrula#token=e2e${'A'.repeat(40)}`);
  const main = await loadedMain(page);
  await main.getByRole('button', { name: tr.auth.verify.confirmSubmit }).click();
  await expect(main.getByRole('link', { name: tr.auth.verify.returnToEvent })).toHaveAttribute(
    'href',
    new RegExp(EVENT_ID),
  );
  expect(await stored(context)).toEqual([]);
});
