import tr from '@/messages/tr.json' with { type: 'json' };

import {
  accountEmail,
  confirmSignupDetailsIfAsked,
  passwordOf,
  registerAccount,
  setPasswordFromEmail,
  signIn,
  submitRegistration,
} from './session';
import { expect, test } from './test';

/**
 * Kayıt (WEB-055 kritik akış 1): kayıt formu gerçek Go'ya gider (zorunlu alanlar, aydınlatma + kullanım koşulları
 * sürümleri), doğrulama e-postası worker → Mailpit yoluyla gelir, bağlantı Türkçe sayfaya yönlenir, doğrulanan hesap
 * girer. Kayıtta koşullar kabul edildiği için koşul kapısı çıkmaz.
 */
test('yeni öğrenci kaydolur, e-postasını Mailpit bağlantısıyla doğrular ve giriş yapar', async ({
  page,
}) => {
  const email = await registerAccount(page, 'student');
  await signIn(page, email, { acceptTerms: false });
  await page.goto('/panel');
  await expect(page).toHaveURL(/\/panel$/);
  await expect(page.locator('main#main h1')).toBeVisible();
  await expect(page.getByRole('heading', { level: 1, name: tr.terms.gate.title })).toHaveCount(0);
});

/**
 * Aynı adresle yeniden kayıt (WEB-150; BE-268, BE-269): sonuç ekranı aynı, parola ikinci e-postadaki bağlantıyla
 * belirlenir; bağlantı kullanılmadan giriş tek 401 iletisini ve doğrulama ipucunu gösterir. Girişten sonra Go'nun
 * istediği kapılar (koşul, kayıt bilgileri) art arda geçilir.
 */
test('doğrulanmamış adresle yeniden kayıt: parola e-postadaki bağlantıyla belirlenir', async ({
  page,
}) => {
  const email = accountEmail('student', 'yeniden');
  await submitRegistration(page, 'student', email);
  const since = await submitRegistration(page, 'student', email);

  await page.goto('/giris');
  const main = page.getByRole('main');
  await main.getByLabel(tr.auth.fields.email, { exact: true }).fill(email);
  await main.getByLabel(tr.auth.fields.password, { exact: true }).fill(passwordOf(email));
  await main.getByRole('button', { name: tr.auth.login.submit, exact: true }).click();
  await expect(main.getByText(tr.errors.identity.invalid_credentials)).toBeVisible();
  await expect(main.getByText(tr.auth.login.unverifiedHint, { exact: true })).toBeVisible();

  await setPasswordFromEmail(page, email, since);
  await signIn(page, email);
  await confirmSignupDetailsIfAsked(page);
  await page.goto('/panel');
  await expect(page.locator('main#main h1')).toBeVisible();
  for (const title of [
    tr.terms.gate.title,
    tr.signupDetails.prompt.title,
    tr.birthDate.prompt.title,
  ]) {
    await expect(page.getByRole('heading', { level: 1, name: title })).toHaveCount(0);
  }
});
