import tr from '@/messages/tr.json' with { type: 'json' };

import { validVkn } from './data';
import { RUN } from './env';
import { registerAccount, signIn } from './session';
import { expect, test } from './test';

/**
 * Şirket başvurusu (kritik akış 5; uyum #116 / WEB-054 gerilemesi): yeni "şirket" hesabı `/sirket/yeni`'den
 * `createCompany` gönderir. BE-165'ten beri vergi kimliği (VKN ya da şahıs şirketi için TCKN) + vergi dairesi
 * zorunlu; form göndermezse Go her başvuruyu 422 `orgs.tax_id_required` ile reddeder ve bu test kırılır.
 *
 * Vergi alanlarının etiketleri WEB-054 ile `company.taxId` altına gelir; o birleşene kadar `tr.json`'da yok, bu yüzden
 * metinle aranır (WEB-054 birleşince `tr.company.taxId.taxNo` / `taxOffice` anahtarlarına geçilebilir).
 */
test('yeni hesap VKN ile şirket başvurusu yapar ve başvuru incelemeye alınır', async ({ page }) => {
  const email = await registerAccount(page, 'company');
  await signIn(page, email);
  await page.goto('/sirket/yeni');
  const main = page.getByRole('main');
  const create = tr.company.create;
  const details = tr.company.details;
  await main.getByLabel(create.name, { exact: true }).fill(`Gerçek Uçtan Uca Yazılım ${RUN}`);
  await main.getByLabel(details.sector, { exact: true }).fill('yazilim');
  await main.getByLabel(details.size, { exact: true }).selectOption('11-50');
  await main.getByLabel(/^Vergi kimlik numarası/).fill(validVkn());
  await main.getByLabel(/^Vergi dairesi/).fill('Kadıköy');
  await main.getByRole('button', { name: create.submit, exact: true }).click();
  await expect(main.getByRole('heading', { name: create.done.title })).toBeVisible();
});
