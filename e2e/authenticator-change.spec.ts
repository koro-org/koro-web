import AxeBuilder from '@axe-core/playwright';
import type { Page, Request } from '@playwright/test';

import { ADMIN_PATHS } from '@/lib/routes';
import tr from '@/messages/tr.json' with { type: 'json' };

import { CLOCK_OFFSET } from './clock';
import { ADMIN_USER_STEPS } from './fixtures';
import { expectEvenPadding } from './notice';
import { expect, loadedMain, PLAIN_SESSION, test } from './test';

/**
 * Doğrulama uygulamasını değiştirme (BE-311, WEB-221). Sahte oturumun rolü ikinci adımı zorunlu kılar (platform
 * yöneticisi): kapatma ve SMS adımını açma sunulmaz (WEB-228), değiştirme çalışır. Rolsüz okurda ikisi de var.
 */
test.use({ signedIn: true, reducedMotion: 'reduce' });

const PATH = '/ayarlar/guvenlik';
const M = tr.security.mfa;
const T = M.change;
const PASSWORD_LABEL = tr.security.reauth.password;
const START = '**/api/v1/me/mfa/totp/change';
const CONFIRM = '**/api/v1/me/mfa/totp/change/confirm';
const SECRET = 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP';
const SHOWN = 'JBSW Y3DP EHPK 3PXP JBSW Y3DP EHPK 3PXP';
const CODES = Array.from({ length: 10 }, (_, i) => `k${i}xy-z${i}wv`);
const PASSWORD = 'uzun-ve-ozel-bir-parola';

const section = (page: Page) => page.getByRole('region', { name: M.title, exact: true });
const open = (page: Page) => section(page).getByRole('button', { name: T.title, exact: true });

type Reply = { status: number; code: string; retryAfter?: number };
const problem = ({ status, code, retryAfter }: Reply) => ({
  status,
  contentType: 'application/problem+json',
  headers: retryAfter ? { 'retry-after': String(retryAfter) } : undefined,
  body: JSON.stringify({ code, status }),
});

/** Go taklidi: başlatma ve onay; `replies` sırayla verilir, bitince başarı. */
async function mockChange(
  page: Page,
  { start = [], confirm = [], lifetime = 15 * 60_000 }: Partial<Mock> = {},
) {
  const seen: { start: unknown[]; confirm: unknown[] } = { start: [], confirm: [] };
  // Sayfanın saati: gerçek an + takımın farkı (`e2e/clock.ts`).
  const now =
    (await page.evaluate(() => performance.timeOrigin + performance.now())) + CLOCK_OFFSET;
  await page.route(START, (route) => {
    seen.start.push(route.request().postDataJSON());
    const reply = start.shift();
    return route.fulfill(
      reply
        ? problem(reply)
        : {
            json: {
              secret_base32: SECRET,
              otpauth_uri: `otpauth://totp/Koro:deniz?secret=${SECRET}&issuer=Koro`,
              expires_at: new Date(now + lifetime).toISOString(),
            },
          },
    );
  });
  await page.route(CONFIRM, (route) => {
    seen.confirm.push(route.request().postDataJSON());
    const reply = confirm.shift();
    return route.fulfill(reply ? problem(reply) : { json: { recovery_codes: CODES } });
  });
  return seen;
}
type Mock = { start: Reply[]; confirm: Reply[]; lifetime: number };

async function openPage(page: Page, mock?: Partial<Mock>) {
  await page.goto(PATH);
  await loadedMain(page);
  return mockChange(page, mock);
}

async function prove(page: Page, recovery = false) {
  await open(page).click();
  if (recovery) await section(page).getByRole('button', { name: T.useRecovery }).click();
  await section(page).getByLabel(PASSWORD_LABEL).fill(PASSWORD);
  await section(page)
    .getByLabel(recovery ? T.recoveryCode : T.oldCode, { exact: true })
    .fill(recovery ? 'aaaa-bbbb' : '654321');
  await section(page).getByRole('button', { name: T.start }).click();
}

async function confirm(page: Page) {
  await section(page).getByLabel(T.newCode).fill('123456');
  await section(page).getByLabel(PASSWORD_LABEL).fill(PASSWORD);
  await section(page).getByRole('button', { name: T.confirm }).click();
}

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
  test(`klavyeyle uçtan uca, ${width} px ${colorScheme}: sır adrese, depoya ve başka isteğe girmez`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    const requests: Request[] = [];
    page.on('request', (request) => requests.push(request));
    const seen = await openPage(page);
    const { keyboard } = page;

    await open(page).press('Enter');
    await expect(section(page).getByRole('heading', { name: T.title })).toBeFocused();
    await expect(section(page).getByText(T.oldStays)).toBeVisible();
    await expectFits(page, width);
    await keyboard.press('Tab');
    await expect(section(page).getByLabel(PASSWORD_LABEL)).toBeFocused();
    await keyboard.type(PASSWORD);
    await keyboard.press('Tab');
    await expect(section(page).getByLabel(T.oldCode)).toBeFocused();
    await keyboard.type('654321');
    await keyboard.press('Enter');

    await expect(section(page).getByRole('heading', { name: T.secretTitle })).toBeFocused();
    await expect(section(page).getByRole('img', { name: M.qrLabel })).toBeVisible();
    await expect(section(page).getByText(SHOWN)).toBeVisible();
    await expect(section(page).getByText(T.oldStays)).toBeVisible();
    await expect(section(page).locator('time')).toHaveText(/^\d{2}[.:]\d{2}$/);
    await expectFits(page, width);
    await keyboard.press('Tab');
    await expect(section(page).getByLabel(T.newCode)).toBeFocused();
    await keyboard.type('123456');
    await keyboard.press('Tab');
    await expect(section(page).getByLabel(PASSWORD_LABEL)).toBeFocused();
    await expect(section(page).getByLabel(PASSWORD_LABEL)).toHaveValue('');
    await keyboard.type(PASSWORD);
    await keyboard.press('Enter');

    await expect(section(page).getByRole('heading', { name: M.codesTitle })).toBeFocused();
    await expect(section(page).getByText(T.done)).toBeVisible();
    await expect(section(page).getByRole('listitem')).toHaveCount(10);
    await expectFits(page, width);
    await keyboard.press('Tab');
    await expect(section(page).getByRole('button', { name: M.codesDone })).toBeFocused();
    await keyboard.press('Enter');
    await expect(section(page).getByText(CODES[0]!)).toHaveCount(0);
    await expect(section(page).getByRole('heading', { name: M.title, exact: true })).toBeFocused();
    await expect(open(page)).toBeVisible();

    expect(seen).toEqual({
      start: [{ reauth: { password: PASSWORD, totp_code: '654321' } }],
      confirm: [{ code: '123456', reauth: { password: PASSWORD } }],
    });
    const secrets = [SECRET, PASSWORD, ...CODES];
    const own = /\/me\/mfa\/totp\/change(\/confirm)?$/;
    for (const request of requests) {
      const sent = own.test(request.url())
        ? request.url()
        : `${request.url()} ${request.postData() ?? ''}`;
      for (const secret of secrets) expect(sent).not.toContain(secret);
    }
    const stored = await page.evaluate(() =>
      JSON.stringify([{ ...localStorage }, { ...sessionStorage }, document.cookie, location.href]),
    );
    for (const secret of secrets) expect(stored).not.toContain(secret);
  });
}

test('kurtarma koduyla: harcanacağı önceden yazar; vazgeçince eskisinin çalıştığı ve kodun harcandığı', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const seen = await openPage(page);
  await open(page).click();
  await section(page).getByRole('button', { name: T.useRecovery }).press('Enter');
  const code = section(page).getByLabel(T.recoveryCode, { exact: true });
  await expect(code).toBeFocused();
  await expect(code).toHaveAccessibleDescription(T.recoveryCodeHint);
  await expectFits(page, 390);
  await code.fill('aaaa-bbbb');
  await section(page).getByLabel(PASSWORD_LABEL).fill(PASSWORD);
  await section(page).getByRole('button', { name: T.start }).click();
  await expect(section(page).getByText(SHOWN)).toBeVisible();
  expect(seen.start).toEqual([{ reauth: { password: PASSWORD, recovery_code: 'aaaa-bbbb' } }]);

  await section(page).getByRole('button', { name: T.cancel, exact: true }).click();
  await expect(open(page)).toBeFocused();
  await expect(section(page).getByRole('status')).toHaveText(`${T.cancelled} ${T.spent}`);
  await expect(section(page).getByText(SHOWN)).toHaveCount(0);
  expect(seen.confirm).toEqual([]);
});

test('başlatma reddi: 403 parçayı söylemez, 503, 429 bekletir', async ({ page }) => {
  const seen = await openPage(page, {
    start: [
      { status: 403, code: 'identity.reauth_failed' },
      { status: 503, code: 'identity.mfa_unavailable' },
      { status: 429, code: 'rate_limited', retryAfter: 90 },
    ],
  });
  await prove(page);
  const alert = section(page).getByRole('alert');
  const submit = section(page).getByRole('button', { name: T.start });
  await expect(alert).toContainText(T.refused);
  await expect(section(page).locator('[aria-invalid]')).toHaveCount(0);
  await submit.click();
  await expect(alert).toContainText(tr.errors.identity.mfa_unavailable);
  await submit.click();
  await expect(alert).toContainText(tr.errors.rate_limited);
  await expect(submit).toHaveAttribute('aria-disabled', 'true');
  await expectFits(page, 360);
  expect(seen.start).toHaveLength(3);
});

test('onay reddi: 422 aynı QR’la yeniden, 409 baştan', async ({ page }) => {
  const seen = await openPage(page, {
    confirm: [
      { status: 422, code: 'identity.invalid_mfa_code' },
      { status: 403, code: 'identity.reauth_failed' },
      { status: 409, code: 'identity.mfa_not_enrolled' },
    ],
  });
  await prove(page, true);
  await confirm(page);
  const alert = section(page).getByRole('alert');
  await expect(alert).toContainText(tr.errors.identity.invalid_mfa_code);
  await expect(section(page).getByText(SHOWN)).toBeVisible();
  await confirm(page);
  await expect(alert).toContainText(tr.errors.identity.reauth_failed);
  await expect(section(page).getByText(SHOWN)).toBeVisible();
  expect(seen.start).toHaveLength(1);

  await confirm(page);
  await expect(alert).toContainText(T.restarted);
  await expect(alert).toContainText(T.spentRestart);
  await expect(alert).toBeFocused();
  await expectEvenPadding(alert);
  await expect(section(page).getByText(SHOWN)).toHaveCount(0);
  await expect(section(page).getByLabel(T.recoveryCode, { exact: true })).toHaveValue('');
  await expectFits(page, 360);
});

test('süre ekranda dolunca baştan başlatılır', async ({ page }) => {
  await openPage(page, { lifetime: 8000 });
  await prove(page);
  await expect(section(page).getByText(SHOWN)).toBeVisible();
  const alert = section(page).getByRole('alert');
  await expect(alert).toContainText(T.restarted, { timeout: 15_000 });
  await expect(alert).not.toContainText(T.spentRestart);
  await expectEvenPadding(alert);
  await expect(section(page).getByText(SHOWN)).toHaveCount(0);
});

test('sayfa yarıda yenilenirse: sır gider, eski uygulama açık, değişiklik baştan', async ({
  page,
}) => {
  const seen = await openPage(page);
  await prove(page);
  await expect(section(page).getByText(SHOWN)).toBeVisible();
  await page.reload();
  await loadedMain(page);
  await expect(section(page).getByText(M.statusOn)).toBeVisible();
  await expect(section(page).getByText(SHOWN)).toHaveCount(0);
  await open(page).click();
  await expect(section(page).getByText(T.oldStays)).toBeVisible();
  await expect(section(page).getByLabel(PASSWORD_LABEL)).toHaveValue('');
  expect(seen.confirm).toEqual([]);
});

const disableForm = (page: Page) => section(page).getByRole('region', { name: M.disableTitle });
const smsStep = (page: Page) =>
  page.getByRole('region', { name: tr.security.smsMfa.title, exact: true });

for (const [width, height, colorScheme] of [
  [390, 844, 'light'],
  [1440, 900, 'dark'],
] as const) {
  test(`ikinci adımı zorunlu rol, ${width} px ${colorScheme}: kapatma ve SMS adımını açma yok`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    await openPage(page);
    await expect(section(page).getByText(tr.errors.identity.mfa_required_by_role)).toBeVisible();
    await expect(disableForm(page)).toHaveCount(0);
    await expect(section(page).getByRole('button', { name: M.regenerateSubmit })).toBeVisible();
    await expect(smsStep(page).getByText(tr.errors.identity.sms_mfa_not_allowed)).toBeVisible();
    await expect(smsStep(page).getByRole('button')).toHaveCount(0);
    await expectFits(page, width);
  });
}

test('rolü olmayan kişi: iki form da var; rol sayfa açıkken geldiyse 409 metni', async ({
  page,
  context,
}) => {
  await context.setExtraHTTPHeaders({ cookie: PLAIN_SESSION });
  await page.setViewportSize({ width: 390, height: 844 });
  await openPage(page);
  await page.route('**/api/v1/me/mfa/totp/disable', (route) =>
    route.fulfill(problem({ status: 409, code: 'identity.mfa_required_by_role' })),
  );
  await page.route('**/api/v1/me/mfa/sms', (route) =>
    route.fulfill(problem({ status: 409, code: 'identity.sms_mfa_not_allowed' })),
  );
  for (const [form, submit, code] of [
    [disableForm(page), M.disableSubmit, 'mfa_required_by_role'],
    [smsStep(page), tr.security.smsMfa.enable, 'sms_mfa_not_allowed'],
  ] as const) {
    await form.getByLabel(tr.security.reauth.totpCode).fill('111111');
    await form.getByRole('button', { name: submit, exact: true }).click();
    await expect(form.getByRole('alert')).toContainText(tr.errors.identity[code]);
  }
  await expectFits(page, 390);
});

test('ikinci adımı zorunlu rol: uygulamayı değiştirir', async ({ page }) => {
  await openPage(page);
  await prove(page);
  await confirm(page);
  await expect(section(page).getByRole('heading', { name: M.codesTitle })).toBeVisible();
});

test('uygulama kapalıyken değiştirme yok, kurulum var', async ({ page, context }) => {
  await context.setExtraHTTPHeaders({ cookie: '__Host-koro_session=e2e-mfa-kurulum' });
  await page.goto(PATH);
  await loadedMain(page);
  await expect(section(page).getByRole('button', { name: M.enrollSubmit })).toBeVisible();
  await expect(open(page)).toHaveCount(0);
});

const D = tr.admin.users.detail;
for (const [id, steps] of Object.entries(ADMIN_USER_STEPS)) {
  const { mfa_enabled: app, sms_mfa_enabled: sms } = steps;
  test(`yönetim: uygulama ${app ? 'açık' : 'kapalı'}, SMS ${sms ? 'açık' : 'kapalı'}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(ADMIN_PATHS.user(id));
    const main = await loadedMain(page);
    const text = app ? (sms ? D.mfaBoth : D.mfaApp) : sms ? D.mfaSms : D.mfaOff;
    await expect(main.locator('dt', { hasText: D.mfa }).locator('+ dd')).toHaveText(text);
    const reset = main.getByRole('region', { name: tr.admin.users.actions.resetMfa });
    await expect(reset).toHaveCount(app || sms ? 1 : 0);
    await expectFits(page, 390);
  });
}

test('yönetim: arama satırında da aynı metin', async ({ page }) => {
  const t = tr.admin.users.search;
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route('**/api/v1/admin/users/search', (route) =>
    route.fulfill({
      json: {
        items: Object.entries(ADMIN_USER_STEPS).map(([user_id, steps], i) => ({
          user_id,
          first_name: `Hesap ${i + 1}`,
          status: 'active',
          signup_persona: 'student',
          created_at: '2026-01-10T10:00:00Z',
          ...steps,
        })),
      },
    }),
  );
  await page.goto('/admin/kullanicilar');
  const main = await loadedMain(page);
  await main.getByRole('button', { name: t.submit, exact: true }).click();
  const results = main.getByRole('region', { name: t.results });
  for (const text of [D.mfaApp, D.mfaSms, D.mfaBoth, D.mfaOff])
    await expect(results.getByText(t.mfa.replace('{step}', text))).toHaveCount(1);
  await expectFits(page, 390);
});
