import tr from '@/messages/tr.json' with { type: 'json' };
import { ADMIN_PATHS, orgPanelPaths } from '@/lib/routes';

import { MODEL_A_OFFERING, payOrder, paymentInstructions, placeOrder, UUID } from './commerce';
import { fmt, syntheticIban } from './data';
import { DEMO } from './env';
import { myOrgId, openUser, reauthTotp, signInStaff, signInWithMfa } from './session';
import { expect, test } from './test';

/**
 * İade talebi (WEB-060; BE-132, Q-26/Q-29; kritik akış 10). Hazırlık API'den (akışın konusu değil): şirket sahibi
 * Model A paketini sipariş eder, finans 1 havaleyi kaydeder, finans 2 eşleştirir (sipariş ödendi). Kullanıcı adımları
 * arayüzden: alıcı ödenmiş siparişin kalemi için iade talep eder (Go'nun talep edilebilir tutarı, sentetik IBAN) →
 * platform yöneticisi talebi incelemeye alır ve kabul eder (aynı işlemde iade kaydı açılır; talep eden o olur) →
 * finans yöneticisi (talep edenden farklı göz) iadeyi yeniden doğrulamayla (TOTP) onaylar → alıcı talebin kabul
 * edildiğini ve iadenin "onaylandı, EFT bekleniyor" durumunu görür. EFT kaydı (dekont yüklemesi) bu akışın dışında.
 */
test('alıcı iade talep eder, platform kabul eder, finans onaylar, alıcı durumu görür', async ({
  page,
  browser,
}) => {
  test.setTimeout(420_000);
  const finance = tr.admin.finance;
  const requests = tr.refundRequests;

  await signInWithMfa(page, DEMO.companyOwner);
  const orgId = await myOrgId(page, 'company', 'company_owner');
  const company = orgPanelPaths('company', orgId).company;
  const main = page.getByRole('main');

  const recorder = await openUser(browser);
  const approver = await openUser(browser);
  const order = await test.step('hazırlık: ödenmiş sipariş (API)', async () => {
    const placed = await placeOrder(page, orgId, MODEL_A_OFFERING);
    const { amount_due_amount } = await paymentInstructions(page, placed.order_id);
    await signInStaff(recorder, DEMO.finance1);
    await signInStaff(approver, DEMO.finance2);
    const result = await payOrder(recorder, approver, placed, amount_due_amount, '09');
    expect(result.order.paid).toBe(true);
    return placed;
  });

  const requestId = await test.step('alıcı kalem için iade talep eder', async () => {
    // WEB-114: ayrı form rotası yok; eski adres İadeler'e sipariş ön seçimiyle gider, yan panel açık gelir.
    await page.goto(company.orderRefund(order.order_id));
    const form = page.getByRole('dialog', { name: requests.order.panelTitle });
    // Tutar Go'nun talep edilebilir tutarıyla dolu gelir; ilk uygun kalem seçili, neden varsayılan ("teslim edilmedi").
    await form
      .getByLabel(requests.form.explanation, { exact: true })
      .fill('Uçtan uca test: hizmet teslim edilmedi, bedelin iadesini istiyoruz.');
    await form.getByLabel(requests.form.iban, { exact: true }).fill(syntheticIban(9));
    await form.getByRole('button', { name: requests.form.submit, exact: true }).click();
    await page.waitForURL(new RegExp(`${company.refundRequests}\\?gonderildi=1$`));
    // Gönderimden sonra yan panel kapanır (açık kalırsa modal listeyi örter), bant ve tablodaki yeni satır "Açık".
    await expect(form).toBeHidden();
    await expect(
      main.getByRole('status').filter({ hasText: requests.buyer.sentNote }),
    ).toBeVisible();
    const row = main
      .getByRole('table', { name: requests.buyer.listTitle, exact: true })
      .getByRole('row')
      .filter({ hasText: order.order_no });
    await expect(row.getByText(requests.statuses.open, { exact: true })).toBeVisible();
    const href = await row
      .getByRole('link', { name: new RegExp(requests.list.detailSr) })
      .getAttribute('href');
    return new RegExp(`/(${UUID})$`).exec(href ?? '')![1]!;
  });

  // Platform yöneticisi (07'de açıldı; açılmadıysa burada parola sıfırlama + TOTP): incele + kabul.
  const admin = await openUser(browser);
  await test.step('platform yöneticisi talebi inceler ve kabul eder', async () => {
    await signInStaff(admin, DEMO.admin);
    await admin.goto(ADMIN_PATHS.finance.refundRequest(requestId));
    const decision = admin.getByRole('region', { name: finance.refundRequests.decisionTitle });
    const steps = finance.refundRequests.steps;
    await decision.getByRole('button', { name: steps.review, exact: true }).click();
    await decision
      .getByRole('button', {
        name: fmt(tr.appShell.actions.confirm, { action: steps.review }),
        exact: true,
      })
      .click();
    await expect(decision.getByText(finance.refundRequests.results.review)).toBeVisible();

    await decision.getByRole('button', { name: steps.accept, exact: true }).click();
    await decision.getByLabel(finance.common.ack, { exact: true }).check();
    await decision.getByRole('button', { name: steps.accept, exact: true }).click();
    await expect(decision.getByText(finance.refundRequests.results.accept)).toBeVisible();
  });

  // Finans 2: kabulün açtığı iadeyi onaylar (talep eden platform yöneticisi; R = TOTP kodu).
  await test.step('finans iadeyi onaylar', async () => {
    await approver.goto(ADMIN_PATHS.finance.refundRequest(requestId));
    const refund = approver.getByRole('region', { name: finance.refundRequests.refundTitle });
    const steps = finance.refunds.steps;
    await refund.getByRole('button', { name: steps.approve, exact: true }).click();
    await refund.getByLabel(finance.common.ack, { exact: true }).check();
    await refund
      .getByLabel(tr.security.reauth.totpCode, { exact: true })
      .fill(await reauthTotp(DEMO.finance2));
    await refund.getByRole('button', { name: steps.approve, exact: true }).click();
    await expect(refund.getByText(finance.refunds.results.approve)).toBeVisible();
  });

  await test.step('alıcı kabulü ve iadenin durumunu görür', async () => {
    await page.goto(company.refundRequest(requestId));
    await expect(main.getByText(requests.statuses.accepted, { exact: true }).first()).toBeVisible();
    await expect(
      main.getByText(requests.refundStatuses.approved, { exact: true }).first(),
    ).toBeVisible();
  });

  for (const other of [recorder, approver, admin]) await other.context().close();
});
