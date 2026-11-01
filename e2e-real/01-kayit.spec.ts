import tr from '@/messages/tr.json' with { type: 'json' };

import { registerAccount, signIn } from './session';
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
