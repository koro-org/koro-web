import tr from '@/messages/tr.json' with { type: 'json' };

import { DEMO } from './env';
import { resetPassword, signInWithMfa } from './session';
import { expect, test } from './test';

/**
 * Yönetim KPI sayfası (kritik akış 8): platform yöneticisinin demo parolası yok (06 H-66); parola sıfırlama
 * (Mailpit bağlantısı) + TOTP kaydı + MFA'lı giriş ile açılır. `/admin` istatistikleri ikincil okumadır (Go 403
 * verirse bölüm gizlenir), bu yüzden sayfanın açılması yetmez: ölçümler bölümü (WEB-102, `adminGetProductMetrics`) görünmeli.
 */
test('platform yöneticisi parolasını sıfırlar, MFA ile girer ve KPI bölümünü görür', async ({
  page,
}) => {
  await resetPassword(page, DEMO.admin);
  await signInWithMfa(page, DEMO.admin);
  await page.goto('/admin');
  const main = page.getByRole('main');
  await expect(main.getByRole('heading', { level: 1, name: tr.admin.home.title })).toBeVisible();
  const kpis = main.getByRole('region', { name: tr.admin.home.kpis.title });
  await expect(kpis.getByText(tr.admin.home.kpis.names.engaged_verified_students)).toBeVisible();
});
