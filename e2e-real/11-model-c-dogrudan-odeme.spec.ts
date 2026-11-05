import tr from '@/messages/tr.json' with { type: 'json' };
import { ADMIN_PATHS, orgPanelPaths } from '@/lib/routes';

import {
  buyFromCatalog,
  matchTransfer,
  MODEL_C_OFFERING,
  PAYEE_IBAN,
  PAYEE_TITLE,
  recordTransfer,
} from './commerce';
import { syntheticPdf } from './data';
import { DEMO } from './env';
import { myOrgId, openUser, signInStaff, signInWithMfa } from './session';
import { expect, test } from './test';

/**
 * Model C (WEB-064; BE-154 ailesi, `adminConfirmDirectPayment`): bedel alıcıdan alacaklıya doğrudan gider, Koro yalnız
 * alıcının ödediği hizmet ücretini tahsil eder. Kullanıcı adımları arayüzden: şirket sahibi (MFA) doğrudan destek
 * paketini sepetten sipariş eder; talimatta Koro'nun ücret payı (referans kodu) ve alacaklıya ayrı doğrudan havale
 * (10'da onaylanan hesap, tam IBAN yalnız MFA'lı alıcı yöneticisine) görünür → finans 1 Koro payının havalesini kaydeder,
 * finans 2 eşleştirir (sipariş hâlâ doğrudan ödemeyi bekler) → finans 1 alıcının alacaklıya yaptığı transferin
 * dekontunu yükleyip doğrudan ödemeyi teyit eder → sipariş ödendi. Doğrudan tutar Koro'nun defterine girmez (Go).
 */
test('Model C: şirket alacaklıya doğrudan öder, finans Koro payını eşler ve doğrudan ödemeyi teyit eder', async ({
  page,
  browser,
}) => {
  test.setTimeout(420_000);
  const purchases = tr.purchases;
  const main = page.getByRole('main');

  await signInWithMfa(page, DEMO.companyOwner);
  const orgId = await myOrgId(page, 'company', 'company_owner');

  const { orderId, orderNo, fee } =
    await test.step('sepetten sipariş: Koro payı + alacaklıya doğrudan havale talimatı', async () => {
      const { orderId: id, instructions } = await buyFromCatalog(page, orgId, MODEL_C_OFFERING);
      const direct = instructions.direct_payments ?? [];
      expect(direct).toHaveLength(1);
      expect(direct[0]!.title).toBe(PAYEE_TITLE);
      expect(direct[0]!.iban.replace(/\s/g, '')).toBe(PAYEE_IBAN);
      expect(direct[0]!.direct_to_payee_amount).toBeGreaterThan(0);

      // Alacaklının satırı (IBAN'ıyla): unvan ve hesap sahibi ayrı alanlar; 10'da hesap sahibi = unvan, ikisi de
      // aynı metni taşır. Değer, tanım listesinde kendi başlığının (`dt`) ardındaki `dd`'den okunur.
      const payment = purchases.payment;
      const row = main
        .getByRole('region', { name: payment.directTitle })
        .getByRole('listitem')
        .filter({ hasText: direct[0]!.iban });
      const value = (label: string) => row.locator(`dt:text-is("${label}") + dd`);
      await expect(row).toHaveCount(1);
      await expect(value(payment.payee)).toHaveText(PAYEE_TITLE);
      await expect(value(payment.holder)).toHaveText(direct[0]!.holder_name);
      await expect(value(payment.iban)).toHaveText(direct[0]!.iban);
      return {
        orderId: id,
        orderNo: instructions.reference_code,
        fee: instructions.amount_due_amount,
      };
    });

  // Koro payı (hizmet ücreti + KDV): Model A'daki gibi havale kaydı + başka bir gözün eşleştirmesi.
  const recorder = await openUser(browser);
  const matcher = await openUser(browser);
  await test.step('finans Koro payının havalesini kaydeder ve eşleştirir', async () => {
    await signInStaff(recorder, DEMO.finance1);
    const transferUrl = await recordTransfer(recorder, { amount: fee, orderNo, tag: '11' });
    await signInStaff(matcher, DEMO.finance2);
    await matchTransfer(matcher, transferUrl, orderNo);
  });

  await test.step('finans doğrudan ödemeyi dekontla teyit eder', async () => {
    await recorder.goto(ADMIN_PATHS.finance.order(orderId));
    const direct = tr.admin.finance.orders.direct;
    const section = recorder.getByRole('region', { name: direct.title });
    await section.getByRole('button', { name: direct.action, exact: true }).click();
    await section.getByLabel(tr.admin.finance.common.ack, { exact: true }).check();
    await section.getByLabel(direct.orderNo, { exact: true }).fill(orderNo);
    await section
      .getByLabel(direct.evidence, { exact: true })
      .setInputFiles(
        syntheticPdf('dogrudan-odeme-dekontu.pdf', `Sentetik transfer dekontu ${orderNo}`),
      );
    await section.getByRole('button', { name: direct.action, exact: true }).click();
    // Başarıda sayfa yenilenir; sipariş ödendiyse teyit bölümü artık çizilmez (yalnız ödeme bekleyen Model C'de).
    // Ücret payı eksik kalsaydı bölüm "Koro ücretinin tahsilatı bekleniyor" iletisiyle dururdu.
    await expect(section).toBeHidden();
  });

  await test.step('alıcı siparişi ödendi görür', async () => {
    await page.goto(orgPanelPaths('company', orgId).company.order(orderId));
    await expect(
      main.getByText(purchases.orderStatuses.paid, { exact: true }).first(),
    ).toBeVisible();
  });

  for (const other of [recorder, matcher]) await other.context().close();
});
