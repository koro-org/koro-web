import AxeBuilder from '@axe-core/playwright';
import type { BrowserContext, Locator, Page } from '@playwright/test';

import en from '@/messages/en.json' with { type: 'json' };
import tr from '@/messages/tr.json' with { type: 'json' };

import { expect, loadedMain, test } from './test';

/** Parola ve e-posta değişikliğinde mevcut numaraya gelen kod (BE-318, WEB-231). */
test.use({ signedIn: true, reducedMotion: 'reduce' });

const SMS_ON = 'e2e-sms-adimi';
const SMS_OFF = 'e2e-sms-sifirlama-kapali';
const PASSWORD = 'uzun-ve-ozel-bir-parola';
const SMS = '246810';

/** İki form: yeri, kanıt ve yeni değer alanları, asıl uç. `order` klavye sırası: numara kodu paroladan hemen sonra. */
const forms = (m: typeof tr | typeof en) => [
  {
    name: 'parola',
    path: '/ayarlar/guvenlik',
    api: '**/api/v1/me/password',
    async open(page: Page) {
      await page.getByRole('button', { name: m.settings.password.change, exact: true }).click();
      return page.getByRole('dialog', { name: m.settings.password.change });
    },
    proof: m.settings.password.current,
    value: { label: m.settings.password.new, text: 'bambaska-uzun-bir-parola' },
    valueFirst: false,
    submit: m.settings.password.submit,
    done: m.settings.password.doneTitle,
    body: { current_password: PASSWORD, new_password: 'bambaska-uzun-bir-parola' },
    refusal: { code: 'identity.password_too_common', location: 'body.new_password' },
    plain: ['current_password', 'new_password'],
  },
  {
    name: 'e-posta',
    path: '/ayarlar/hesap',
    api: '**/api/v1/me/email-change',
    open: async (page: Page) =>
      page.getByRole('region', { name: m.settings.account.signInTitle, exact: true }),
    proof: m.security.reauth.password,
    value: { label: m.settings.email.newEmail, text: 'yeni@ornek.example' },
    valueFirst: true,
    submit: m.settings.email.submit,
    done: m.settings.email.sentTitle,
    body: { new_email: 'yeni@ornek.example', reauth: { password: PASSWORD } },
    refusal: { code: 'identity.invalid_email', location: 'body.new_email' },
    plain: ['new_email', 'reauth.password'],
  },
];
type Form = ReturnType<typeof forms>[number];

const field = (box: Locator, label: string) => box.getByLabel(label, { exact: true });
const button = (box: Locator, name: string) => box.getByRole('button', { name, exact: true });

/** Go taklidi: numaraya kod ve asıl istek. `replies` asıl isteğin sırayla verilecek retleri, bitince başarı. */
async function openForm(
  context: BrowserContext,
  page: Page,
  form: Form,
  {
    session = SMS_ON,
    prefix = '',
    replies = [] as { code: string; location: string }[],
  }: { session?: string; prefix?: string; replies?: { code: string; location: string }[] } = {},
) {
  await context.setExtraHTTPHeaders({ cookie: `__Host-koro_session=${session}` });
  const seen: Record<'sms' | 'change', unknown[]> = { sms: [], change: [] };
  await page.route('**/api/v1/me/phone/change-code', (route) => {
    seen.sms.push(route.request().postDataJSON());
    return route.fulfill({ json: { expires_at: '2026-12-23T11:58:00Z', phone_hint: '***67' } });
  });
  await page.route(form.api, (route) => {
    seen.change.push(route.request().postDataJSON());
    const reply = replies.shift();
    if (!reply) return route.fulfill({ json: {} });
    return route.fulfill({
      status: 422,
      contentType: 'application/problem+json',
      body: JSON.stringify({
        code: reply.code,
        status: 422,
        errors: [{ location: reply.location, message: 'x' }],
      }),
    });
  });
  await page.goto(`${prefix}${form.path}`);
  await loadedMain(page);
  return { box: await form.open(page), seen };
}

async function expectFits(page: Page, box: Locator) {
  for (const target of [page.locator('html'), box])
    expect(await target.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
  // Renk geçişinin ara değeri kontrast ihlali sayılmasın (açılan pencerenin düğmesi).
  await box.evaluate((el) =>
    Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished.catch(() => undefined))),
  );
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' | ')}`)).toEqual([]);
}

const names = (box: Locator) =>
  box.locator('input').evaluateAll((all) => all.map((input) => (input as HTMLInputElement).name));

const P = tr.security.phoneCode;

for (const form of forms(tr)) {
  for (const [width, height, colorScheme] of [
    [360, 740, 'dark'],
    [1440, 900, 'light'],
  ] as const) {
    test(`${form.name}: klavyeyle uçtan uca, ${width} px ${colorScheme}; tek SMS, tek istek`, async ({
      context,
      page,
    }) => {
      await page.setViewportSize({ width, height });
      await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
      const { box, seen } = await openForm(context, page, form);
      const { keyboard } = page;
      await expect(box.getByText(P.intro)).toBeVisible();
      await expectFits(page, box);

      const typeValue = async () => {
        await expect(field(box, form.value.label)).toBeFocused();
        await keyboard.type(form.value.text);
      };
      await field(box, form.valueFirst ? form.value.label : form.proof).focus();
      if (form.valueFirst) {
        await typeValue();
        await keyboard.press('Tab');
      }
      await expect(field(box, form.proof)).toBeFocused();
      await keyboard.type(PASSWORD);
      await keyboard.press('Tab');
      await expect(button(box, P.send)).toBeFocused();
      await keyboard.press('Enter');
      await expect(box.getByText('***67')).toBeVisible();
      await expect(button(box, P.resend)).toBeFocused();
      await expectFits(page, box);
      await keyboard.press('Tab');
      await expect(field(box, P.code)).toBeFocused();
      await keyboard.type(SMS);
      if (!form.valueFirst) {
        await keyboard.press('Tab');
        await typeValue();
      }
      await keyboard.press('Enter');
      await expect(box.getByRole('heading', { name: form.done })).toBeFocused();

      expect(seen).toEqual({
        sms: [{ reauth: { password: PASSWORD } }],
        change: [{ ...form.body, phone_code: SMS }],
      });
      const stored = await page.evaluate(() =>
        JSON.stringify([
          { ...localStorage },
          { ...sessionStorage },
          document.cookie,
          location.href,
        ]),
      );
      for (const secret of [PASSWORD, SMS]) expect(stored).not.toContain(secret);
    });
  }

  test(`${form.name}: yanlış kod yalnız kendi alanını boşaltır; reddedilen yeni değer kodu silmez`, async ({
    context,
    page,
  }) => {
    const { box, seen } = await openForm(context, page, form, {
      replies: [{ code: 'identity.invalid_sms_code', location: 'body.phone_code' }, form.refusal],
    });
    await field(box, form.value.label).fill(form.value.text);
    await field(box, form.proof).fill(PASSWORD);
    await field(box, P.code).fill('111111');
    await button(box, form.submit).click();
    const alert = box.getByRole('alert');
    await expect(alert).toBeFocused();
    await expect(alert).toContainText(`${P.code}: ${tr.errors.identity.invalid_sms_code}`);
    await expect(field(box, P.code)).toHaveValue('');
    await expect(field(box, form.proof)).toHaveValue(PASSWORD);
    await expect(field(box, form.value.label)).toHaveValue(form.value.text);
    await expectFits(page, box);

    await field(box, P.code).fill(SMS);
    await button(box, form.submit).click();
    await expect(alert).toContainText(`${form.value.label}: `);
    await expect(field(box, P.code)).toHaveValue(SMS);
    await button(box, form.submit).click();
    await expect(box.getByRole('heading', { name: form.done })).toBeVisible();
    expect(seen.sms).toEqual([]);
    expect(seen.change).toEqual([
      { ...form.body, phone_code: '111111' },
      { ...form.body, phone_code: SMS },
      { ...form.body, phone_code: SMS },
    ]);
  });

  test(`${form.name}: SMS adımı kapalıyken form değişmez`, async ({ context, page }) => {
    const { box, seen } = await openForm(context, page, form, { session: SMS_OFF });
    expect(await names(box)).toEqual(form.plain);
    await expect(box.getByText(P.intro)).toHaveCount(0);
    await expect(button(box, P.send)).toHaveCount(0);
    await field(box, form.value.label).fill(form.value.text);
    await field(box, form.proof).fill(PASSWORD);
    await button(box, form.submit).click();
    await expect(box.getByRole('heading', { name: form.done })).toBeVisible();
    expect(seen).toEqual({ sms: [], change: [form.body] });
  });
}

for (const form of forms(en)) {
  test(`${form.name}, İngilizce: aynı alanlar ve metinler`, async ({ context, page }) => {
    const { box } = await openForm(context, page, form, { prefix: '/en' });
    const S = en.security.phoneCode;
    await expect(box.getByText(S.intro)).toBeVisible();
    await expect(button(box, S.send)).toBeVisible();
    await expect(field(box, S.code)).toBeVisible();
    await expectFits(page, box);
  });
}
