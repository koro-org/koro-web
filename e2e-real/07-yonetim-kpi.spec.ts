import tr from '@/messages/tr.json' with { type: 'json' };

import { DEMO } from './env';
import { emailLink } from './mailpit';
import { newPassword, signInWithMfa } from './session';
import { rememberAccount } from './state';
import { expect, test } from './test';

/**
 * Yönetim KPI sayfası (kritik akış 8): platform yöneticisinin demo parolası yok (06 H-66); parola sıfırlama
 * (Mailpit bağlantısı) + TOTP kaydı + MFA'lı giriş ile açılır. `/admin` istatistikleri ikincil okumadır (Go 403
 * verirse bölüm gizlenir), bu yüzden sayfanın açılması yetmez: `getAdminStats` bölümü görünmeli.
 */
test('platform yöneticisi parolasını sıfırlar, MFA ile girer ve KPI bölümünü görür', async ({
  page,
}) => {
  await page.goto('/sifre-sifirla');
  const main = page.getByRole('main');
  const reset = tr.auth.reset;
  await main.getByLabel(tr.auth.fields.email, { exact: true }).fill(DEMO.admin);
  const since = new Date();
  await main.getByRole('button', { name: reset.requestSubmit, exact: true }).click();
  await expect(main.getByRole('heading', { name: reset.requestDoneTitle })).toBeVisible();

  await page.goto(await emailLink(DEMO.admin, 'reset-password', { since }));
  const password = newPassword();
  await main.getByLabel(tr.auth.fields.newPassword, { exact: true }).fill(password);
  await main.getByRole('button', { name: reset.confirmSubmit, exact: true }).click();
  await expect(main.getByRole('heading', { name: reset.doneTitle })).toBeVisible();
  rememberAccount(DEMO.admin, { password });

  await signInWithMfa(page, DEMO.admin);
  await page.goto('/admin');
  await expect(main.getByRole('heading', { level: 1, name: tr.admin.home.title })).toBeVisible();
  await expect(main.getByText(tr.stats.admin.users.total).first()).toBeVisible();
});
