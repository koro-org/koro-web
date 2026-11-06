import { RUN } from './env';
import { applyForCompany } from './onboarding';
import { registerAccount, signIn } from './session';
import { test } from './test';

/**
 * Şirket başvurusu (kritik akış 5; uyum #116 / WEB-054 gerilemesi): yeni "şirket" hesabı `/sirket/yeni`'den
 * `createCompany` gönderir; zorunlu vergi kimliği göndermezse Go her başvuruyu reddeder ve bu test kırılır. Başvurunun
 * yönetici onayı 14'te.
 */
test('yeni hesap VKN ile şirket başvurusu yapar ve başvuru incelemeye alınır', async ({ page }) => {
  const email = await registerAccount(page, 'company');
  await signIn(page, email);
  await applyForCompany(page, `Gerçek Uçtan Uca Yazılım ${RUN}`);
});
