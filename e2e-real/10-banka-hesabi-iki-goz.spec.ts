import type { Page } from '@playwright/test';

import tr from '@/messages/tr.json' with { type: 'json' };
import { ADMIN_PATHS, orgPanelPaths } from '@/lib/routes';

import { PAYEE_IBAN, PAYEE_TITLE } from './commerce';
import { startsWith, syntheticPdf } from './data';
import { DEMO } from './env';
import { myOrgId, openUser, passwordOf, reauthTotp, signIn, signInStaff } from './session';
import { expect, test } from './test';

/**
 * Alacaklı banka hesabı (WEB-064; BE-037, 03 §6.1 dört göz; Model C ve hakedişin ön koşulu). Kullanıcı adımları
 * arayüzden: ana kulübün yöneticisi (demo; MFA'sız rol, yeniden doğrulama parolayla) alacaklının sayfasında hesap
 * sahibi (= hukuki tarafın unvanı), sentetik IBAN ve kanıt belgesiyle başvurur; belge tarayıcıdan Go'nun imzaladığı
 * adrese doğrudan yüklenir (kenar vekili üzerinden SeaweedFS) → finans 1 (başvuran ve belgeyi yükleyen değil) kuyrukta
 * kanıtı ve unvanı kontrol eder (1. göz) → finans 2 (ne başvuran ne 1. göz) yeniden doğrulamayla (TOTP) onaylar →
 * kulüp hesabı "Onaylı" görür. 11 (Model C talimatı) ve 12 (hakediş) bu onaylı hesaba dayanır.
 */
const accounts = tr.admin.finance.bankAccounts;

/** Kuyrukta bu alacaklının kartı (yeni yığında bekleyen tek başvuru). */
function accountCard(page: Page) {
  return page
    .getByRole('main')
    .getByRole('article')
    .filter({ has: page.getByRole('heading', { name: startsWith(`${PAYEE_TITLE} · `) }) });
}

test('kulüp banka hesabı başvurur, iki ayrı finans yöneticisi kontrol edip onaylar', async ({
  page,
  browser,
}) => {
  test.setTimeout(420_000);
  const payees = tr.payees;
  const main = page.getByRole('main');

  await signIn(page, DEMO.clubAdmin);
  const clubId = await myOrgId(page, 'club', 'club_admin');
  const club = orgPanelPaths('club', clubId);

  const payeeUrl = await test.step('kulüp kanıtla IBAN başvurusu yapar', async () => {
    await page.goto(club.payments);
    await main.getByRole('link', { name: PAYEE_TITLE, exact: true }).click();
    await expect(main.getByRole('heading', { level: 1, name: payees.detailTitle })).toBeVisible();
    await expect(main.getByText(payees.fields.noApprovedAccount, { exact: true })).toBeVisible();

    const form = payees.form;
    await main.getByLabel(form.holderName, { exact: true }).fill(PAYEE_TITLE);
    await main.getByLabel(form.bankName, { exact: true }).fill('ÖRNEK Test Bankası');
    await main.getByLabel(form.iban, { exact: true }).fill(PAYEE_IBAN);
    await main
      .getByLabel(form.evidence, { exact: true })
      .setInputFiles(
        syntheticPdf('hesap-ozeti.pdf', 'Sentetik hesap ozeti - uctan uca test, gercek degil'),
      );
    await main
      .getByLabel(tr.security.reauth.password, { exact: true })
      .fill(passwordOf(DEMO.clubAdmin));
    await main.getByRole('button', { name: form.submit, exact: true }).click();
    await expect(main.getByRole('heading', { name: form.submittedTitle })).toBeVisible();
    await expect(
      main.getByText(payees.accounts.statuses.pending_verification, { exact: true }).first(),
    ).toBeVisible();
    return page.url();
  });

  // Finans 1: kuyrukta belge (taranınca indirilebilir) + unvan kontrolü.
  const verifier = await openUser(browser);
  await test.step('finans 1 kanıtı ve unvanı kontrol eder (1. göz)', async () => {
    await signInStaff(verifier, DEMO.finance1);
    await verifier.goto(ADMIN_PATHS.finance.bankAccounts);
    const card = accountCard(verifier);
    // Go yalnız taranmış (yığında no-op tarayıcı: "skipped") kanıtla kontrol kabul eder (409 files.not_clean);
    // tarama worker'da: belge düğmesi görünene dek sayfa yenilenir.
    await expect(async () => {
      await verifier.reload();
      await expect(card.getByRole('button', { name: accounts.evidence, exact: true })).toBeVisible({
        timeout: 2_000,
      });
    }).toPass({ timeout: 60_000 });

    const steps = accounts.steps;
    await card.getByRole('button', { name: steps.verify, exact: true }).click();
    await card.getByLabel(steps.evidenceOk, { exact: true }).check();
    await card.getByLabel(steps.holderMatchesParty, { exact: true }).check();
    await card
      .getByLabel(steps.note, { exact: true })
      .fill('Uçtan uca test: sentetik kanıt belgesi kontrol edildi.');
    await card.getByRole('button', { name: steps.verify, exact: true }).click();
    await expect(verifier.getByRole('main').getByText(accounts.results.verify)).toBeVisible();
  });

  // Finans 2: başvurandan ve 1. gözden farklı; onay yeniden doğrulama (TOTP) ister, geri alınamaz.
  const approver = await openUser(browser);
  await test.step('finans 2 hesabı onaylar (2. göz)', async () => {
    await signInStaff(approver, DEMO.finance2);
    await approver.goto(ADMIN_PATHS.finance.bankAccounts);
    const card = accountCard(approver);
    const steps = accounts.steps;
    await card.getByRole('button', { name: steps.approve, exact: true }).click();
    await card.getByLabel(tr.admin.finance.common.ack, { exact: true }).check();
    await card
      .getByLabel(tr.security.reauth.totpCode, { exact: true })
      .fill(await reauthTotp(DEMO.finance2));
    await card.getByRole('button', { name: steps.approve, exact: true }).click();
    await expect(approver.getByRole('main').getByText(accounts.results.approve)).toBeVisible();
  });

  await test.step('kulüp hesabı onaylı görür', async () => {
    await page.goto(payeeUrl);
    await expect(
      main.getByText(payees.accounts.statuses.approved, { exact: true }).first(),
    ).toBeVisible();
    await expect(main.getByText(payees.fields.noApprovedAccount, { exact: true })).toBeHidden();
  });

  for (const other of [verifier, approver]) await other.context().close();
});
