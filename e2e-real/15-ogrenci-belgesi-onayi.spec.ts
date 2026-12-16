import tr from '@/messages/tr.json' with { type: 'json' };
import type { UniversityList } from '@/lib/api/generated/model';
import { ADMIN_PATHS, EDU_VERIFICATION_PATH } from '@/lib/routes';

import { syntheticPdf } from './data';
import { DEMO } from './env';
import { DOCUMENT_STUDENT, unclaimedClub } from './onboarding';
import { api, NEW_ACCOUNT_NAME, openUser, registerAccount, signIn, signInStaff } from './session';
import { expect, test } from './test';

/**
 * Öğrenci belgesi onayı (WEB-071; uyum #116, kabul K1.2). Yeni öğrenci (`.edu.tr` adresi yok) doğrulama sayfasında
 * "Öğrenci belgesi" yöntemini seçer, üniversitesini arayıp seçer ve belgesini imzalı adrese yükler (`submitEduDocument`). Platform yöneticisi kuyrukta belgeyi
 * açar (indirir) ve onaylar; öğrenci doğrulanmış görünür. Üniversite, seed'in sahiplenilmemiş kulübünün üniversitesi: 16 bu
 * hesapla o kulübü sahiplenir (dosyalar ad sırasıyla, 15 düşerse 16'nın ilk testi de düşer).
 */
test('öğrenci belgesini yükler; platform yöneticisi açıp onaylar; öğrenci doğrulanır', async ({
  page,
  browser,
}) => {
  test.setTimeout(300_000);
  const edu = tr.profile.edu;
  const review = tr.admin.edu;
  const main = page.getByRole('main');

  const email = await registerAccount(page, 'student', { label: DOCUMENT_STUDENT });
  await signIn(page, email);
  const club = await unclaimedClub(page);
  const { items } = await api<UniversityList>(page, 'GET', '/api/v1/universities?limit=100');
  const university = items.find((u) => u.university_id === club.university_id);
  if (!university) throw new Error(`Kulübün üniversitesi dizinde yok: ${club.university_id}`);

  await test.step('öğrenci belgesini gönderir', async () => {
    await page.goto(EDU_VERIFICATION_PATH);
    // Yöntem seçimi (koro-design B15, WEB-110): belge formu "Öğrenci belgesi" seçilince açılır.
    await main.getByRole('radio', { name: edu.methods.document, exact: true }).check();
    await main.getByRole('searchbox', { name: edu.universitySearch }).fill(university.name);
    await main.getByRole('button', { name: edu.universitySearchSubmit, exact: true }).click();
    await main
      .getByRole('radio', { name: `${university.name} (${university.city})`, exact: true })
      .check();
    await main
      .getByLabel(edu.documentField, { exact: true })
      .setInputFiles(
        syntheticPdf(
          'ogrenci-belgesi.pdf',
          'Sentetik ogrenci belgesi - uctan uca test, gercek degil',
        ),
      );
    await main.getByRole('button', { name: edu.documentSubmit, exact: true }).click();
    await expect(main.getByText(edu.reviewTitle, { exact: true })).toBeVisible();
  });

  const admin = await openUser(browser);
  const adminMain = admin.getByRole('main');
  await test.step('yönetici belgeyi açar ve onaylar', async () => {
    await signInStaff(admin, DEMO.admin);
    await admin.goto(ADMIN_PATHS.eduVerifications);
    const card = adminMain.getByRole('article').filter({
      has: admin.getByRole('heading', {
        name: `${NEW_ACCOUNT_NAME.first} ${NEW_ACCOUNT_NAME.last}`,
      }),
    });
    // Go belgeyi taranmadan açmaz, onaylatmaz (409 `files.not_clean`); tarama worker'da (yığında no-op tarayıcı).
    await expect(async () => {
      const [download] = await Promise.all([
        admin.waitForEvent('download', { timeout: 5_000 }),
        card.getByRole('button', { name: review.openDocument, exact: true }).click(),
      ]);
      expect(await download.failure()).toBeNull();
    }).toPass({ timeout: 90_000 });

    await card.getByRole('radio', { name: review.decisions.verified, exact: true }).check();
    await expect(card.getByLabel(review.universityChoice, { exact: true })).toHaveValue(
      university.university_id,
    );
    await card.getByRole('button', { name: review.submit, exact: true }).click();
    await expect(adminMain.getByText(review.decided.verified, { exact: true })).toBeVisible();
  });

  await test.step('öğrenci doğrulanmış görünür', async () => {
    await page.reload();
    await expect(main.getByText(edu.verifiedTitle, { exact: true })).toBeVisible();
  });

  await admin.context().close();
});
