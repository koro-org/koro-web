import tr from '@/messages/tr.json' with { type: 'json' };
import { ADMIN_PATHS, orgPanelPaths } from '@/lib/routes';

import {
  bankReference,
  deliverOrder,
  MODEL_A_OFFERING,
  payOrder,
  paymentInstructions,
  placeOrder,
  UUID,
} from './commerce';
import { fmt, startsWith, syntheticPdf } from './data';
import { DEMO } from './env';
import { myOrgId, openUser, reauthTotp, signIn, signInStaff, signInWithMfa } from './session';
import { expect, test } from './test';

/**
 * Hakediş ve EFT kaydı (WEB-064; BE-044/092, 03 §5.17, §6.1 dört göz). Hazırlık API'den (akışın konusu değil): şirket
 * Model A paketini sipariş eder, finans havaleyi kaydedip eşler (ödendi), kulüp teslimi işaretler, şirket onaylar →
 * kalem hakedişe hazır. Kullanıcı adımları arayüzden: finans 1 hakedişe hazır kalemlerden bu siparişin kalemiyle
 * hakediş hazırlar (hesap 10'da onaylanan alacaklı hesabında dondurulur) → finans 2 (hazırlayan değil) yeniden
 * doğrulamayla (TOTP) onaylar → finans 1 bankadaki EFT'yi dekont (tarayıcıdan imzalı adrese yükleme) ve banka
 * referansıyla kaydeder → kulüp hakediş ödemesini "ödendi", banka referansını, ödenen kalemi ve dekontu görür.
 */
test('finans hakediş hazırlar, başka finans onaylar, EFT dekontla kaydedilir, kulüp görür', async ({
  page,
  browser,
}) => {
  test.setTimeout(420_000);
  const finance = tr.admin.finance;
  const payouts = tr.payouts;

  await signInWithMfa(page, DEMO.companyOwner);
  const companyId = await myOrgId(page, 'company', 'company_owner');
  const recorder = await openUser(browser);
  const approver = await openUser(browser);
  const club = await openUser(browser);

  const order = await test.step('hazırlık: ödenmiş ve teslim edilmiş sipariş (API)', async () => {
    const placed = await placeOrder(page, companyId, MODEL_A_OFFERING);
    const { amount_due_amount } = await paymentInstructions(page, placed.order_id);
    await signInStaff(recorder, DEMO.finance1);
    await signInStaff(approver, DEMO.finance2);
    const paid = await payOrder(recorder, approver, placed, amount_due_amount, '12');
    expect(paid.order.paid).toBe(true);
    await signIn(club, DEMO.clubAdmin);
    const line = await deliverOrder(club, page, placed);
    expect(line.fulfillment_status).toBe('fulfilled');
    return placed;
  });
  const orderNo = order.order_no;

  const payoutUrl = await test.step('finans 1 siparişin kalemiyle hakediş hazırlar', async () => {
    await recorder.goto(ADMIN_PATHS.finance.payables);
    const payables = finance.payables;
    const group = recorder
      .getByRole('main')
      .getByRole('article')
      .filter({
        has: recorder.getByRole('link', {
          name: fmt(payables.order, { orderNo }),
          exact: true,
        }),
      });
    await group.getByRole('button', { name: payables.create, exact: true }).click();
    // Yalnız bu siparişin kalemi (08'in kalemi de hazır olabilir); tutarı Go hesaplar.
    await group
      .getByRole('checkbox', {
        name: startsWith(fmt(payables.lineOption, { orderNo, amount: '' })),
      })
      .check();
    await group.getByRole('button', { name: payables.create, exact: true }).click();
    await recorder.waitForURL(new RegExp(`${ADMIN_PATHS.finance.payouts}/${UUID}$`));
    await expect(
      recorder.getByRole('main').getByText(finance.common.waiting.ownRequest),
    ).toBeVisible();
    return recorder.url();
  });

  await test.step('finans 2 hakedişi onaylar (dört göz, TOTP)', async () => {
    await approver.goto(payoutUrl);
    const steps = approver.getByRole('region', { name: finance.payouts.stepsTitle });
    const labels = finance.payouts.steps;
    await steps.getByRole('button', { name: labels.approve, exact: true }).click();
    await steps.getByLabel(finance.common.ack, { exact: true }).check();
    await steps
      .getByLabel(tr.security.reauth.totpCode, { exact: true })
      .fill(await reauthTotp(DEMO.finance2));
    await steps.getByRole('button', { name: labels.approve, exact: true }).click();
    await expect(steps.getByText(finance.payouts.results.approve)).toBeVisible();
  });

  const eftReference = bankReference('12-EFT');
  await test.step("finans 1 EFT'yi dekont ve banka referansıyla kaydeder", async () => {
    await recorder.goto(payoutUrl);
    const steps = recorder.getByRole('region', { name: finance.payouts.stepsTitle });
    const labels = finance.payouts.steps;
    const receipt = finance.common.receipt;
    await steps.getByRole('button', { name: labels.markPaid, exact: true }).click();
    await steps.getByLabel(finance.common.ack, { exact: true }).check();
    await steps
      .getByLabel(receipt.file, { exact: true })
      .setInputFiles(syntheticPdf('eft-dekontu.pdf', `Sentetik EFT dekontu ${eftReference}`));
    await steps.getByLabel(receipt.bankReference, { exact: true }).fill(eftReference);
    await steps.getByRole('button', { name: labels.markPaid, exact: true }).click();
    await expect(steps.getByText(finance.payouts.results.markPaid)).toBeVisible();
  });

  await test.step('kulüp ödenen hakedişi, referansı ve dekontu görür', async () => {
    const clubId = await myOrgId(club, 'club', 'club_admin');
    await club.goto(orgPanelPaths('club', clubId).payouts);
    const main = club.getByRole('main');
    await main
      .getByRole('article')
      .filter({ hasText: payouts.statuses.paid })
      .first()
      .getByRole('link')
      .click();
    await club.waitForURL(new RegExp(`/hakedisler/${UUID}$`));
    await expect(main.getByText(payouts.explain.paid)).toBeVisible();
    await expect(main.getByText(eftReference, { exact: true })).toBeVisible();
    await expect(
      main.getByRole('link', { name: startsWith(fmt(payouts.itemValue, { orderNo, amount: '' })) }),
    ).toBeVisible();
    // Dekont taranınca indirilebilir (yığında no-op tarayıcı, worker'da): düğme görünene dek yenilenir.
    await expect(async () => {
      await club.reload();
      await expect(
        main.getByRole('button', { name: payouts.downloadReceipt, exact: true }),
      ).toBeVisible({ timeout: 2_000 });
    }).toPass({ timeout: 60_000 });
  });

  for (const other of [recorder, approver, club]) await other.context().close();
});
