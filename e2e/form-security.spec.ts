import type { Page } from '@playwright/test';

import tr from '@/messages/tr.json' with { type: 'json' };

import { expect, test } from './test';

/**
 * WEB-051: sayfa hidrasyonu bitmeden (JS kapalı, yavaş ağ, paket yüklenemedi) gönderilen form alanları adrese
 * düşmez. Önceki hâl: `<form>`'da yöntem yoktu → tarayıcının kendi GET gönderimi `/giris?email=…&password=…`.
 * Katmanlar: `ClientForm` (`method="post"`, `action` yok), gönder düğmesi hidrasyona kadar `disabled`, proxy (sayfaya
 * POST → 303 GET; hassas adlı sorgu → sorgusuz adrese 303).
 */
const EMAIL = 'e2e-ogrenci@example.test';
const PASSWORD = 'e2e-gizli-parola-WEB051';

/** Sayfanın bütün isteklerinin adresleri: parola ve e-posta hiçbirinde görünmemeli. */
function watchUrls(page: Page): string[] {
  const urls: string[] = [];
  page.on('request', (request) => urls.push(request.url()));
  return urls;
}

function expectNoSecretsIn(urls: readonly string[]) {
  const leaked = urls.filter(
    (url) =>
      url.includes(PASSWORD) ||
      url.includes(encodeURIComponent(EMAIL)) ||
      url.includes(EMAIL) ||
      /[?&]password=/.test(url),
  );
  expect(leaked, 'adreste parola/e-posta').toEqual([]);
}

async function fillLogin(page: Page) {
  await page.getByLabel(tr.auth.fields.email).fill(EMAIL);
  await page.getByLabel(tr.auth.fields.password).fill(PASSWORD);
}

test.describe('JS kapalı', () => {
  test.use({ javaScriptEnabled: false });

  for (const [path, formId] of [
    ['/giris', 'login'],
    ['/kayit', 'register'],
  ] as const) {
    test(`${path}: form POST, action yok, düğme kapalı, JS notu görünür`, async ({ page }) => {
      await page.goto(path);
      const form = page.locator(`form#${formId}`);
      await expect(form).toHaveAttribute('method', 'post');
      expect(await form.getAttribute('action')).toBeNull();
      // Kayıt adım adım (WEB-110): ilk adımda gönder düğmesi yok, "Devam et" `type="button"` (gönderim yapmaz).
      const submit = form.locator('button[type="submit"]');
      if (formId === 'login') await expect(submit).toBeDisabled();
      else await expect(submit).toHaveCount(0);
      // Playwright'ın metin seçicisi `<noscript>`'i atlar; JS kapalıyken içerik DOM'dadır ve görünür.
      const note = form.locator('noscript p');
      await expect(note).toBeVisible();
      expect(await note.innerHTML()).toBe(tr.forms.scriptRequired);
    });
  }

  test('giriş: Enter ile gönderim denemesi adrese parola yazmaz', async ({ page }) => {
    const urls = watchUrls(page);
    await page.goto('/giris');
    await fillLogin(page);
    await page.getByLabel(tr.auth.fields.password).press('Enter');
    await page.getByRole('button', { name: tr.auth.login.submit }).click({ force: true });
    await page.waitForLoadState('load');
    expect(new URL(page.url()).pathname).toBe('/giris');
    expectNoSecretsIn([...urls, page.url()]);
  });
});

test('hidrasyon bitmeden (JS paketleri yüklenmedi) gönderim: POST → 303 → aynı sayfa, adreste parola yok', async ({
  page,
}) => {
  // Satır içi betikler çalışır, React paketleri gelmez: tarayıcı formu kendisi gönderir.
  await page.route('**/_next/static/chunks/**', (route) => route.abort());
  const urls = watchUrls(page);
  await page.goto('/giris?next=%2Fduyurular', { waitUntil: 'domcontentloaded' });
  const form = page.locator('form#login');
  await expect(form.locator('button[type="submit"]')).toBeDisabled();
  await fillLogin(page);

  const landed = page.waitForResponse((r) => r.request().redirectedFrom()?.method() === 'POST');
  // Devre dışı düğmeye rağmen yerel gönderim (eski/önbellekteki sayfa ya da başka bir yol): yöntem POST olmalı.
  await form.evaluate((f: HTMLFormElement) => f.requestSubmit());
  const response = await landed;

  const post = response.request().redirectedFrom()!;
  expect(post.postData()).toContain('password=');
  expect((await post.response())?.status()).toBe(303);
  expect(response.request().method()).toBe('GET');
  const url = new URL(response.url());
  expect(url.pathname).toBe('/giris');
  expect(url.search).toBe('?next=%2Fduyurular');
  expectNoSecretsIn([...urls, page.url()]);
});

test('adreste hassas parametre: proxy sorgusuz adrese 303 ile yönlendirir', async ({
  page,
  request,
}) => {
  const leaky = `/giris?email=${encodeURIComponent(EMAIL)}&password=${PASSWORD}&next=%2Fpanel`;
  const res = await request.get(leaky, { maxRedirects: 0 });
  expect(res.status()).toBe(303);
  const location = new URL(res.headers().location!, 'http://localhost');
  expect(location.pathname).toBe('/giris');
  expect(location.search).toBe('');

  await page.goto(leaky);
  expect(new URL(page.url()).search).toBe('');
  await expect(page.getByLabel(tr.auth.fields.password)).toHaveValue('');
});
