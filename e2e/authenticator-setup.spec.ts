import AxeBuilder from '@axe-core/playwright';
import type { BrowserContext, Page, Request } from '@playwright/test';

import en from '@/messages/en.json' with { type: 'json' };
import tr from '@/messages/tr.json' with { type: 'json' };

import { MFA_SETUP_SESSION_VALUE } from './fixtures';
import { expectEvenPadding } from './notice';
import { expect, loadedMain, test } from './test';

/** Doğrulama uygulaması kurulumunun onayında mevcut numaraya gelen kod (BE-314, WEB-224). */
test.use({ signedIn: true, reducedMotion: 'reduce' });

const PATH = '/ayarlar/guvenlik';
const SMS_ON = 'e2e-sms-adimi';
const M = tr.security.mfa;
const P = tr.security.phoneCode;
const E = tr.errors.identity;
const PASSWORD_LABEL = tr.security.reauth.password;
const SECRET = 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP';
const CODES = Array.from({ length: 10 }, (_, i) => `k${i}xy-z${i}wv`);
const PASSWORD = 'uzun-ve-ozel-bir-parola';
const SMS = '246810';
const APP = '123456';

const section = (page: Page, title = M.title) =>
  page.getByRole('region', { name: title, exact: true });
const field = (page: Page, label: string) => section(page).getByLabel(label, { exact: true });
const button = (page: Page, name: string) => section(page).getByRole('button', { name });

type Reply = { status: number; code: string; retryAfter?: number };

/** Go taklidi: başlatma, numaraya kod ve onay. `replies` onayın sırayla verilecek retleri, bitince başarı. */
async function mockSetup(page: Page, replies: Reply[] = []) {
  const seen: Record<'start' | 'sms' | 'confirm', unknown[]> = { start: [], sms: [], confirm: [] };
  await page.route('**/api/v1/me/mfa/totp', (route) => {
    seen.start.push(route.request().postDataJSON());
    return route.fulfill({
      json: {
        secret_base32: SECRET,
        otpauth_uri: `otpauth://totp/Koro:deniz?secret=${SECRET}&issuer=Koro`,
      },
    });
  });
  await page.route('**/api/v1/me/phone/change-code', (route) => {
    seen.sms.push(route.request().postDataJSON());
    return route.fulfill({
      json: { expires_at: '2026-12-23T11:58:00Z', phone_hint: '***67' },
    });
  });
  await page.route('**/api/v1/me/mfa/totp/confirm', (route) => {
    seen.confirm.push(route.request().postDataJSON());
    const reply = replies.shift();
    if (!reply) return route.fulfill({ json: { recovery_codes: CODES } });
    const { status, code, retryAfter } = reply;
    return route.fulfill({
      status,
      contentType: 'application/problem+json',
      headers: retryAfter ? { 'retry-after': String(retryAfter) } : undefined,
      body: JSON.stringify({ code, status }),
    });
  });
  return seen;
}

async function openPage(context: BrowserContext, page: Page, session: string, replies?: Reply[]) {
  await context.setExtraHTTPHeaders({ cookie: `__Host-koro_session=${session}` });
  await page.goto(PATH);
  await loadedMain(page);
  return mockSetup(page, replies);
}

async function start(page: Page) {
  await field(page, PASSWORD_LABEL).fill(PASSWORD);
  await button(page, M.enrollSubmit).click();
  await expect(section(page).getByRole('heading', { name: M.secretTitle })).toBeFocused();
}

async function fillAll(page: Page) {
  await field(page, PASSWORD_LABEL).fill(PASSWORD);
  await button(page, P.send).click();
  await expect(section(page).getByText('***67')).toBeVisible();
  await field(page, P.code).fill(SMS);
  await field(page, M.code).fill(APP);
}

const names = (page: Page) =>
  section(page)
    .locator('input')
    .evaluateAll((all) => all.map((input) => (input as HTMLInputElement).name));

async function expectFits(page: Page, width: number) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    width,
  );
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' | ')}`)).toEqual([]);
}

for (const [width, height, colorScheme] of [
  [390, 844, 'dark'],
  [1440, 900, 'light'],
] as const) {
  test(`klavyeyle uçtan uca, ${width} px ${colorScheme}: tek SMS, tek onay; kodlar başka isteğe girmez`, async ({
    context,
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    const requests: Request[] = [];
    page.on('request', (request) => requests.push(request));
    const seen = await openPage(context, page, SMS_ON);
    const { keyboard } = page;

    await field(page, PASSWORD_LABEL).focus();
    await keyboard.type(PASSWORD);
    await keyboard.press('Enter');
    await expect(section(page).getByRole('heading', { name: M.secretTitle })).toBeFocused();
    await expect(section(page).getByText(P.intro)).toBeVisible();
    await expectFits(page, width);

    await keyboard.press('Tab');
    await expect(field(page, PASSWORD_LABEL)).toBeFocused();
    await keyboard.type(PASSWORD);
    await keyboard.press('Tab');
    await expect(button(page, P.send)).toBeFocused();
    await keyboard.press('Enter');
    await expect(section(page).getByText('***67')).toBeVisible();
    await expect(button(page, P.resend)).toBeFocused();
    await expectFits(page, width);
    await keyboard.press('Tab');
    await expect(field(page, P.code)).toBeFocused();
    await keyboard.type(SMS);
    await keyboard.press('Tab');
    await expect(field(page, M.code)).toBeFocused();
    await keyboard.type(APP);
    await keyboard.press('Enter');
    await expect(section(page).getByRole('heading', { name: M.codesTitle })).toBeFocused();

    expect(seen).toEqual({
      start: [{ reauth: { password: PASSWORD } }],
      sms: [{ reauth: { password: PASSWORD } }],
      confirm: [{ code: APP, reauth: { password: PASSWORD }, phone_code: SMS }],
    });
    const own = /\/me\/(mfa\/totp(\/confirm)?|phone\/change-code)$/;
    for (const request of requests) {
      const sent = own.test(request.url())
        ? request.url()
        : `${request.url()} ${request.postData() ?? ''}`;
      for (const secret of [SECRET, PASSWORD, SMS, ...CODES]) expect(sent).not.toContain(secret);
    }
    const stored = await page.evaluate(() =>
      JSON.stringify([{ ...localStorage }, { ...sessionStorage }, document.cookie, location.href]),
    );
    for (const secret of [SECRET, PASSWORD, SMS, ...CODES]) expect(stored).not.toContain(secret);
  });
}

test('yanlış kodlar: yalnız yanlış numara kodu boşalır, aynı SMS yeniden kullanılır', async ({
  context,
  page,
}) => {
  const seen = await openPage(context, page, SMS_ON, [
    { status: 422, code: 'identity.invalid_sms_code' },
    { status: 422, code: 'identity.invalid_mfa_code' },
  ]);
  await start(page);
  await fillAll(page);
  const alert = section(page).getByRole('alert');

  await button(page, M.confirmSubmit).click();
  await expect(alert).toBeFocused();
  await expect(alert).toContainText(`${P.code}: ${E.invalid_sms_code}`);
  await expect(field(page, P.code)).toHaveValue('');
  await expect(field(page, M.code)).toHaveValue(APP);
  await expect(field(page, PASSWORD_LABEL)).toHaveValue(PASSWORD);

  await field(page, P.code).fill('135790');
  await button(page, M.confirmSubmit).click();
  await expect(alert).toContainText(`${M.code}: ${E.invalid_mfa_code}`);
  await expect(field(page, P.code)).toHaveValue('135790');

  await field(page, M.code).fill('654321');
  await button(page, M.confirmSubmit).click();
  await expect(section(page).getByRole('heading', { name: M.codesTitle })).toBeVisible();
  expect(seen.sms).toHaveLength(1);
  expect(seen.confirm).toEqual([
    { code: APP, reauth: { password: PASSWORD }, phone_code: SMS },
    { code: APP, reauth: { password: PASSWORD }, phone_code: '135790' },
    { code: '654321', reauth: { password: PASSWORD }, phone_code: '135790' },
  ]);
});

test('kurulum düşmüşse başa döner, uyarı odakta', async ({ context, page }) => {
  await openPage(context, page, SMS_ON, [{ status: 409, code: 'identity.mfa_not_enrolled' }]);
  await start(page);
  await fillAll(page);
  await button(page, M.confirmSubmit).click();
  const alert = section(page).getByRole('alert');
  await expect(alert).toHaveText(E.mfa_not_enrolled);
  await expect(alert).toBeFocused();
  await expect(button(page, M.enrollSubmit)).toBeVisible();
  await expect(section(page).getByRole('img', { name: M.qrLabel })).toHaveCount(0);
  await expectEvenPadding(alert);
  await expectFits(page, page.viewportSize()!.width);
  await start(page);
  await expect(alert).toHaveCount(0);
});

test('429: var olan metin, form bekletir, kodlar kalır', async ({ context, page }) => {
  const seen = await openPage(context, page, SMS_ON, [
    { status: 429, code: 'rate_limited', retryAfter: 90 },
  ]);
  await start(page);
  await fillAll(page);
  await button(page, M.confirmSubmit).click();
  await expect(section(page).getByRole('alert')).toContainText(tr.errors.rate_limited);
  await expect(button(page, M.confirmSubmit)).toHaveAttribute('aria-disabled', 'true');
  await expect(field(page, P.code)).toHaveValue(SMS);
  await field(page, M.code).press('Enter');
  expect(seen.confirm).toHaveLength(1);
});

test('SMS adımı kapalıyken kurulum değişmez', async ({ context, page }) => {
  const seen = await openPage(context, page, MFA_SETUP_SESSION_VALUE);
  await start(page);
  expect(await names(page)).toEqual(['code', 'reauth.password']);
  await expect(section(page).getByText(P.intro)).toHaveCount(0);
  await expect(button(page, P.send)).toHaveCount(0);
  await field(page, M.code).fill(APP);
  await field(page, PASSWORD_LABEL).fill(PASSWORD);
  await button(page, M.confirmSubmit).click();
  await expect(section(page).getByRole('heading', { name: M.codesTitle })).toBeVisible();
  expect(seen).toEqual({
    start: [{ reauth: { password: PASSWORD } }],
    sms: [],
    confirm: [{ code: APP, reauth: { password: PASSWORD } }],
  });
});

test('İngilizce: aynı alanlar ve metinler', async ({ context, page }) => {
  await context.setExtraHTTPHeaders({ cookie: `__Host-koro_session=${SMS_ON}` });
  await page.goto(`/en${PATH}`);
  await loadedMain(page);
  await mockSetup(page);
  const S = en.security;
  const box = section(page, S.mfa.title);
  await box.getByLabel(S.reauth.password, { exact: true }).fill(PASSWORD);
  await box.getByRole('button', { name: S.mfa.enrollSubmit }).click();
  await expect(box.getByText(S.phoneCode.intro)).toBeVisible();
  await expect(box.getByRole('button', { name: S.phoneCode.send })).toBeVisible();
  await expect(box.getByLabel(S.phoneCode.code, { exact: true })).toBeVisible();
  await expect(box.getByLabel(S.mfa.code, { exact: true })).toBeVisible();
  await expectFits(page, page.viewportSize()!.width);
});
