import tr from '@/messages/tr.json' with { type: 'json' };

import { DEMO } from './env';
import { resetPassword, signInWithMfa } from './session';
import { expect, test } from './test';

/**
 * Yönetim KPI sayfası (kritik akış 8): platform yöneticisinin demo parolası yok (06 H-66); parola sıfırlama
 * (Mailpit bağlantısı) + TOTP kaydı + MFA'lı giriş ile açılır. `/admin` istatistikleri ikincil okumadır (Go 403
 * verirse bölüm gizlenir), bu yüzden sayfanın açılması yetmez: `getAdminStats` bölümü görünmeli.
 */
test('platform yöneticisi parolasını sıfırlar, MFA ile girer ve KPI bölümünü görür', async ({
  page,
}) => {
  await resetPassword(page, DEMO.admin);
  await signInWithMfa(page, DEMO.admin);
  await page.goto('/admin');
  const main = page.getByRole('main');
  await expect(main.getByRole('heading', { level: 1, name: tr.admin.home.title })).toBeVisible();
  await expect(main.getByText(tr.stats.admin.users.total).first()).toBeVisible();
});
