import tr from '@/messages/tr.json' with { type: 'json' };
import { moneyInputValue } from '@/lib/money';
import { ADMIN_PATHS, orgPanelPaths } from '@/lib/routes';

import {
  bankReference,
  MODEL_A_OFFERING,
  paymentInstructions,
  transferDescription,
} from './commerce';
import { fmt, pastDate } from './data';
import { DEMO } from './env';
import { myOrgId, openUser, signIn, signInStaff, signInWithMfa } from './session';
import { expect, test } from './test';

/**
 * Ticaret akışı, Model A (WEB-060; kritik akış 9): şirket sahibi (MFA) katalogdaki kulüp destek paketini sepete koyup
 * sipariş verir ve havale talimatını görür (referans kodu + Koro'nun tahsilat hesabı) → finans yöneticisi 1 bankada
 * gördüğü havaleyi elle kaydeder (açıklamada referans kodu) → **başka** bir finans yöneticisi (2) havaleyi Go'nun
 * önerdiği siparişle, referans kodunu elle yazarak eşleştirir (ödeme yakalanır, defter yazılır) → sipariş ödendi →
 * satıcı kulübün yöneticisi teslimi işaretler → alıcı teslimi onaylar → kalem hakedişe hazır kalemlerde (payout sırası)
 * görünür. Hakediş oluşturulmaz: demo alacaklının onaylı banka hesabı yok (Go 409 `parties.no_approved_account`).
 * Bütün kullanıcı adımları arayüzden; tutar Go'nun talimatından okunur (istemci hesaplamaz).
 */
const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';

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
      await page.goto(company.offerings);
      await main.getByRole('link', { name: MODEL_A_OFFERING, exact: true }).click();
      await expect(main.getByRole('heading', { level: 1, name: MODEL_A_OFFERING })).toBeVisible();
      await main.getByRole('button', { name: purchases.cart.add, exact: true }).click();
      await expect(main.getByText(purchases.cart.notices.added)).toBeVisible();

      // Sepet aynı sekmenin belleğinde (sessionStorage): aynı sekmede sepet sayfası.
      await page.goto(company.company.cart);
      await expect(main.getByRole('link', { name: MODEL_A_OFFERING, exact: true })).toBeVisible();
      await main.getByRole('button', { name: purchases.cart.submit, exact: true }).click();
      await expect(main.getByText(purchases.cart.placedNote)).toBeVisible();
      await main.getByRole('link', { name: purchases.order.paymentLink, exact: true }).click();
      await page.waitForURL(new RegExp(`/siparisler/(${UUID})/odeme$`));
      const id = new RegExp(`/siparisler/(${UUID})/odeme$`).exec(page.url())![1]!;

      // Talimat Go'nun: referans kodu ekranda, tutar (kuruş) aynı uçtan.
      const instructions = await paymentInstructions(page, id);
      await expect(main.getByText(purchases.payment.koroTitle)).toBeVisible();
      await expect(main.locator('strong', { hasText: instructions.reference_code })).toBeVisible();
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
    await recorder.goto(ADMIN_PATHS.finance.transfers);
    const entry = finance.transfers.entry;
    const form = recorder.getByRole('region', { name: entry.createTitle });
    await form.getByLabel(entry.valueDate, { exact: true }).fill(pastDate(1));
    await form.getByLabel(entry.amount, { exact: true }).fill(moneyInputValue(amount));
    await form.getByLabel(entry.bankReference, { exact: true }).fill(bankReference('08'));
    await form.getByLabel(entry.description, { exact: true }).fill(transferDescription(orderNo));
    await form.getByRole('button', { name: entry.create, exact: true }).click();
    await form.getByRole('link', { name: entry.createdLink, exact: true }).click();
    await recorder.waitForURL(new RegExp(`${ADMIN_PATHS.finance.transfers}/${UUID}$`));
    await expect(
      recorder.getByRole('main').getByText(finance.transfers.statuses.unmatched).first(),
    ).toBeVisible();
    return recorder.url();
  });

  // Finans 2 (dört göz: kaydeden değil): önerilen siparişle eşleştirir, referans kodunu kendisi yazar.
  const matcher = await openUser(browser);
  await test.step('finans 2 havaleyi siparişle eşleştirir', async () => {
    await signInStaff(matcher, DEMO.finance2);
    await matcher.goto(transferUrl);
    const steps = matcher.getByRole('region', { name: finance.transfers.stepsTitle });
    const match = finance.transfers.match;
    await steps
      .getByRole('button', { name: fmt(match.withSuggestion, { orderNo }), exact: true })
      .click();
    await steps.getByLabel(finance.common.ack, { exact: true }).check();
    await steps.getByLabel(match.orderNo, { exact: true }).fill(orderNo);
    await steps.getByRole('button', { name: match.submit, exact: true }).click();
    await expect(steps.getByText(match.done.split(':')[0]!)).toBeVisible();
  });

  await test.step('alıcı siparişi ödendi görür', async () => {
    await page.goto(company.company.order(orderId));
    await expect(
      main.getByText(purchases.orderStatuses.paid, { exact: true }).first(),
    ).toBeVisible();
    await expect(
      main.getByText(purchases.order.fulfillment.pending, { exact: true }),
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
    const order = purchases.order;
    await main.getByRole('button', { name: order.confirmLine, exact: true }).click();
    await main
      .getByRole('button', {
        name: fmt(tr.appShell.actions.confirm, { action: order.confirmLine }),
        exact: true,
      })
      .click();
    await expect(main.getByText(order.fulfillment.fulfilled, { exact: true })).toBeVisible();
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
