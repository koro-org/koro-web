import tr from '@/messages/tr.json' with { type: 'json' };
import { ADMIN_PATHS, orgPanelPaths } from '@/lib/routes';

import { buyFromCatalog, matchTransfer, MODEL_A_OFFERING, recordTransfer } from './commerce';
import { fmt } from './data';
import { DEMO } from './env';
import { myOrgId, openUser, signIn, signInStaff, signInWithMfa } from './session';
import { expect, test } from './test';

/**
 * Ticaret akışı, Model A (WEB-060; kritik akış 9): şirket sahibi (MFA) katalogdaki kulüp destek paketini sepete koyup
 * sipariş verir ve havale talimatını görür (referans kodu + Koro'nun tahsilat hesabı) → finans yöneticisi 1 bankada
 * gördüğü havaleyi elle kaydeder (açıklamada referans kodu) → **başka** bir finans yöneticisi (2) havaleyi Go'nun
 * önerdiği siparişle, referans kodunu elle yazarak eşleştirir (ödeme yakalanır, defter yazılır) → sipariş ödendi →
 * satıcı kulübün yöneticisi teslimi işaretler → alıcı teslimi onaylar → kalem hakedişe hazır kalemlerde (payout sırası)
 * görünür. Hakediş burada oluşturulmaz: demo alacaklının banka hesabı 10'da onaylanır, hakediş 12'de (WEB-064).
 * Bütün kullanıcı adımları arayüzden; tutar Go'nun talimatından okunur (istemci hesaplamaz).
 */
test('şirket sipariş verir, finans havaleyi eşler, kulüp teslim eder, kalem hakedişe hazır', async ({
  page,
  browser,
}) => {
  test.setTimeout(420_000);
  const purchases = tr.purchases;
  const finance = tr.admin.finance;

  // Alıcı: katalog → teklif → sepet → sipariş → havale talimatı.
  await signInWithMfa(page, DEMO.companyOwner);
  const orgId = await myOrgId(page, 'company', 'company_owner');
  const company = orgPanelPaths('company', orgId);
  const main = page.getByRole('main');

  const { orderId, orderNo, amount } =
    await test.step('sepetten sipariş ve havale talimatı', async () => {
      const { orderId: id, instructions } = await buyFromCatalog(page, orgId, MODEL_A_OFFERING);
      return {
        orderId: id,
        orderNo: instructions.reference_code,
        amount: instructions.amount_due_amount,
      };
    });

  // Finans 1: bankada görülen havaleyi elle kaydeder.
  const recorder = await openUser(browser);
  const transferUrl = await test.step('finans 1 havaleyi kaydeder', async () => {
    await signInStaff(recorder, DEMO.finance1);
    return recordTransfer(recorder, { amount, orderNo, tag: '08' });
  });

  // Finans 2 (dört göz: kaydeden değil): önerilen siparişle eşleştirir, referans kodunu kendisi yazar.
  const matcher = await openUser(browser);
  await test.step('finans 2 havaleyi siparişle eşleştirir', async () => {
    await signInStaff(matcher, DEMO.finance2);
    await matchTransfer(matcher, transferUrl, orderNo);
  });

  await test.step('alıcı siparişi ödendi görür', async () => {
    await page.goto(company.company.order(orderId));
    await expect(
      main.getByText(purchases.orderStatuses.paid, { exact: true }).first(),
    ).toBeVisible();
    // Kalemler tablosunda teslim durumu çipi (WEB-113 koro-design `siparis.html`: "Bekliyor").
    const lines = main.getByRole('table', { name: purchases.order.linesTitle, exact: true });
    await expect(
      lines.getByText(tr.company.insights.teslimDurumu.pending, { exact: true }),
    ).toBeVisible();
  });

  // Satıcı: kulübün yöneticisi (demo; MFA istemeyen rol) satış ayrıntısında teslimi işaretler.
  const seller = await openUser(browser);
  await test.step('kulüp teslimi işaretler', async () => {
    await signIn(seller, DEMO.clubAdmin);
    const clubId = await myOrgId(seller, 'club', 'club_admin');
    await seller.goto(orgPanelPaths('club', clubId).sale(orderId));
    const sale = seller.getByRole('main');
    const delivery = tr.sales.delivery;
    await sale.getByRole('button', { name: delivery.mark, exact: true }).click();
    await sale
      .getByRole('button', {
        name: fmt(tr.appShell.actions.confirm, { action: delivery.mark }),
        exact: true,
      })
      .click();
    await expect(
      sale.getByText(tr.sales.fulfillmentStatuses.marked, { exact: true }),
    ).toBeVisible();
  });

  await test.step('alıcı teslimi onaylar', async () => {
    await page.goto(company.company.order(orderId));
    // "Sıradaki adım" kartında "Teslimi onayla" onay penceresini açar (WEB-113; pencere `<main>` dışında). Gerekçesiz,
    // geri alınmaz onay `alertdialog` (`DecisionDialog`: itiraz hakkı kapanır).
    const dialogs = purchases.order.dialogs;
    await main.getByRole('button', { name: dialogs.confirm, exact: true }).click();
    const dialog = page.getByRole('alertdialog', { name: dialogs.confirmTitle });
    await dialog.getByRole('button', { name: dialogs.confirm, exact: true }).click();
    const lines = main.getByRole('table', { name: purchases.order.linesTitle, exact: true });
    await expect(
      lines.getByText(tr.company.insights.teslimDurumu.fulfilled, { exact: true }),
    ).toBeVisible();
  });

  await test.step('kalem hakedişe hazır kalemlerde', async () => {
    await recorder.goto(ADMIN_PATHS.finance.payables);
    await expect(
      recorder
        .getByRole('main')
        .getByRole('link', { name: fmt(finance.payables.order, { orderNo }), exact: true }),
    ).toBeVisible();
  });

  for (const other of [recorder, matcher, seller]) await other.context().close();
});
