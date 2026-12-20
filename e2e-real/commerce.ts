import type { Page } from '@playwright/test';

import tr from '@/messages/tr.json' with { type: 'json' };
import { moneyInputValue } from '@/lib/money';
import { ADMIN_PATHS, orgPanelPaths } from '@/lib/routes';
import type {
  BrowseOfferingsOutputBody,
  CollectionAccountList,
  CreateOrderOutputBody,
  IncomingTransferDTO,
  LegalPartyList,
  LineStateDTO,
  MatchResultDTO,
  OrderDTO,
  PaymentInstructionsDTO,
} from '@/lib/api/generated/model';

import { fmt, pastDate, syntheticIban } from './data';
import { RUN } from './env';
import { api } from './session';
import { expect } from './test';

/**
 * Ticaret akışlarının ortak verisi, API hazırlığı ve finansın tekrarlanan arayüz adımları (WEB-060, WEB-064). Demo
 * verisinin Model A teklifi (koro-backend `db/seed/commerce.go`): ana kulübün sattığı, teslimi kulübün işaretlediği,
 * alacaklısı etkin destek paketi; sıfır komisyon, banka havalesiyle Koro'nun tahsilat hesabına (seed'in onaylı
 * varsayılan hesabı). Başlıklar sentetiktir.
 */
export const MODEL_A_OFFERING = 'ÖRNEK Kulüp Destek Paketi';

/**
 * Model C teklifi (`db/seed/commerce_direct.go`): aynı kulüp ve alacaklı; bedel alıcıdan alacaklıya doğrudan, Koro
 * yalnız alıcının ödediği hizmet ücretini (ve KDV'sini) tahsil eder. Talimat alacaklının onaylı hesabını ister (10).
 */
export const MODEL_C_OFFERING = 'ÖRNEK Doğrudan Kulüp Destek Paketi';

/**
 * Ana kulübün tek alacaklısı (seed: hukuki tarafı doğrulanmış vakıf, etkin, **banka hesabı yok**). 10 bu unvanla
 * (hesap sahibi = unvan; not gerekmez) sentetik IBAN'a başvurur; 11 ve 12 onaylı hesap olarak onu bekler.
 */
export const PAYEE_TITLE = 'ÖRNEK Demo Eğitim Vakfı';
export const PAYEE_IBAN = syntheticIban(1010);

/** Go'nun kimlikleri (UUID) adres kalıplarında. */
export const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';

/** Koşu boyunca tekil banka referansı (Go aynı hesapta aynı referansı 409 ile reddeder). */
export function bankReference(tag: string): string {
  return `E2E-${RUN}-${tag}`.toUpperCase();
}

/** Havale açıklaması: bankanın gösterdiği gibi, referans kodu tek başına (Go açıklamadan ayıklar). */
export function transferDescription(orderNo: string): string {
  return `${orderNo} siparis odemesi`;
}

/** Şirket kataloğunda başlığı tam `title` olan satıştaki teklif (`browseOfferings`). */
export async function offeringByTitle(page: Page, title: string): Promise<string> {
  const list = await api<BrowseOfferingsOutputBody>(
    page,
    'GET',
    `/api/v1/offerings?limit=50&q=${encodeURIComponent(title)}`,
  );
  const offering = list.items.find((o) => o.title === title);
  if (!offering) throw new Error(`katalogda "${title}" yok (demo verisi?)`);
  return offering.offering_id;
}

/**
 * Hazırlık: şirket yöneticisi (MFA'lı oturum) teklifin bir adedini şirketin doğrulanmış alıcı fatura bilgisiyle
 * sipariş eder (`createOrder`, arayüzdeki sepetin tek isteği). Döner: siparişin kendisi (Model A: tek sipariş).
 */
export async function placeOrder(buyer: Page, orgId: string, title: string): Promise<OrderDTO> {
  const offeringId = await offeringByTitle(buyer, title);
  const parties = await api<LegalPartyList>(buyer, 'GET', `/api/v1/orgs/${orgId}/legal-parties`);
  const party = parties.items.find((p) => p.kind === 'buyer_company' && p.status === 'verified');
  if (!party) throw new Error('şirketin doğrulanmış alıcı fatura bilgisi yok (demo verisi?)');
  const placed = await api<CreateOrderOutputBody>(
    buyer,
    'POST',
    `/api/v1/orgs/${orgId}/orders`,
    { buyer_party_id: party.party_id, lines: [{ offering_id: offeringId, quantity: 1 }] },
    { idempotent: true },
  );
  const order = placed.orders[0];
  if (placed.orders.length !== 1 || !order) throw new Error('tek sipariş bekleniyordu');
  return order;
}

/**
 * Alıcı (MFA'lı şirket sahibi), arayüzden: katalog → teklif → sepete ekle → sepet → "Sipariş ver" → "Ödeme talimatını
 * gör". Sepet aynı sekmenin belleğinde (sessionStorage): aynı sekmede sepet sayfası. Talimat Go'nun: referans kodu ve
 * Koro'nun tahsilat bölümü ekranda; tutarlar (kuruş) aynı uçtan döner (istemci hesaplamaz).
 */
export async function buyFromCatalog(
  page: Page,
  orgId: string,
  title: string,
): Promise<{ orderId: string; instructions: PaymentInstructionsDTO }> {
  const purchases = tr.purchases;
  const company = orgPanelPaths('company', orgId);
  const main = page.getByRole('main');
  await page.goto(company.offerings);
  await main.getByRole('link', { name: title, exact: true }).click();
  await expect(main.getByRole('heading', { level: 1, name: title })).toBeVisible();
  await main.getByRole('button', { name: purchases.cart.add, exact: true }).click();
  await expect(main.getByText(purchases.cart.added, { exact: true })).toBeVisible();

  await page.goto(company.company.cart);
  await expect(main.getByRole('link', { name: title, exact: true })).toBeVisible();
  await main.getByRole('button', { name: purchases.cart.submit, exact: true }).click();
  await expect(main.getByText(purchases.cart.referenceCode, { exact: true })).toBeVisible();
  await main.getByRole('link', { name: purchases.cart.paymentLink, exact: true }).click();
  const paymentPage = new RegExp(`/siparisler/(${UUID})/odeme$`);
  await page.waitForURL(paymentPage);
  const orderId = paymentPage.exec(page.url())![1]!;

  const instructions = await paymentInstructions(page, orderId);
  await expect(main.getByText(purchases.payment.koroTitle)).toBeVisible();
  await expect(main.locator('strong', { hasText: instructions.reference_code })).toBeVisible();
  return { orderId, instructions };
}

/** Alıcının havale talimatı (`getOrderPaymentInstructions`): referans kodu ve kalan tutar (kuruş). */
export async function paymentInstructions(
  buyer: Page,
  orderId: string,
): Promise<PaymentInstructionsDTO> {
  return api<PaymentInstructionsDTO>(
    buyer,
    'GET',
    `/api/v1/orders/${orderId}/payment-instructions`,
  );
}

/** Koro'nun etkin varsayılan tahsilat hesabı (finans; seed onaylı hesabı açar). */
export async function collectionAccountId(finance: Page): Promise<string> {
  const accounts = await api<CollectionAccountList>(
    finance,
    'GET',
    '/api/v1/admin/collection-accounts',
  );
  const account = accounts.items.find((a) => a.status === 'active' && a.is_default);
  if (!account) throw new Error('etkin varsayılan tahsilat hesabı yok (seed demo?)');
  return account.account_id;
}

/**
 * Hazırlık: ödenmiş siparişin tek kalemini satıcı kulüp teslim edildi işaretler (`markOrderLineFulfilled`), alıcı
 * onaylar (`confirmOrderLine`); kalem `fulfilled` olur, Model A'da bekleme süresi 0 gün: hakedişe hazır.
 */
export async function deliverOrder(
  seller: Page,
  buyer: Page,
  order: OrderDTO,
): Promise<LineStateDTO> {
  const line = order.lines[0];
  if (order.lines.length !== 1 || !line) throw new Error('tek kalemli sipariş bekleniyordu');
  await api(
    seller,
    'POST',
    `/api/v1/order-lines/${line.line_id}/mark-fulfilled`,
    {},
    { idempotent: true },
  );
  return api<LineStateDTO>(
    buyer,
    'POST',
    `/api/v1/order-lines/${line.line_id}/confirm`,
    undefined,
    {
      idempotent: true,
    },
  );
}

/**
 * Finans 1, arayüzden: bankada görülen havaleyi elle kaydeder (`/admin/finans/gelen-havaleler`, açıklamada referans
 * kodu) ve havalenin ayrıntısını açar. Döner: ayrıntı sayfasının adresi (eşleştiren başka bir göz orada açar).
 */
export async function recordTransfer(
  recorder: Page,
  { amount, orderNo, tag }: { amount: number; orderNo: string; tag: string },
): Promise<string> {
  const finance = tr.admin.finance;
  const entry = finance.transfers.entry;
  await recorder.goto(ADMIN_PATHS.finance.transfers);
  const form = recorder.getByRole('region', { name: entry.createTitle });
  await form.getByLabel(entry.valueDate, { exact: true }).fill(pastDate(1));
  await form.getByLabel(entry.amount, { exact: true }).fill(moneyInputValue(amount));
  await form.getByLabel(entry.bankReference, { exact: true }).fill(bankReference(tag));
  await form.getByLabel(entry.description, { exact: true }).fill(transferDescription(orderNo));
  await form.getByRole('button', { name: entry.create, exact: true }).click();
  await form.getByRole('link', { name: entry.createdLink, exact: true }).click();
  await recorder.waitForURL(new RegExp(`${ADMIN_PATHS.finance.transfers}/${UUID}$`));
  await expect(
    recorder.getByRole('main').getByText(finance.transfers.statuses.unmatched).first(),
  ).toBeVisible();
  return recorder.url();
}

/**
 * Finans 2 (kaydeden değil), arayüzden: havaleyi Go'nun önerdiği siparişle eşleştirir; referans kodunu kendisi yazar
 * (ödeme yakalanır, defter yazılır). Model C'de havale Koro'nun ücret payıdır.
 */
export async function matchTransfer(matcher: Page, transferUrl: string, orderNo: string) {
  const finance = tr.admin.finance;
  const match = finance.transfers.match;
  await matcher.goto(transferUrl);
  const steps = matcher.getByRole('region', { name: finance.transfers.stepsTitle });
  await steps
    .getByRole('button', { name: fmt(match.withSuggestion, { orderNo }), exact: true })
    .click();
  await steps.getByLabel(finance.common.ack, { exact: true }).check();
  await steps.getByLabel(match.orderNo, { exact: true }).fill(orderNo);
  await steps.getByRole('button', { name: match.submit, exact: true }).click();
  // İleti "… {orderNo} numaralı siparişe {applied} işlendi." Tutarın biçimi yerele bağlı; sipariş numarasına kadar
  // olan kısım doğrulanır (sipariş durumu ayrı rozette).
  const done = fmt(match.done.split('{applied}')[0]!, { orderNo }).trim();
  await expect(steps.getByText(done)).toBeVisible();
}

/**
 * Hazırlık: siparişin havalesini öder. Bir finans yöneticisi gelen havaleyi kaydeder (`adminCreateIncomingTransfer`),
 * **başka** biri siparişle eşleştirir (`adminMatchIncomingTransfer`, referans kodu elle; ödeme yakalanır, defter yazılır).
 */
export async function payOrder(
  recorder: Page,
  matcher: Page,
  order: { order_id: string; order_no: string },
  amount: number,
  tag: string,
): Promise<MatchResultDTO> {
  const transfer = await api<IncomingTransferDTO>(
    recorder,
    'POST',
    '/api/v1/admin/incoming-transfers',
    {
      collection_account_id: await collectionAccountId(recorder),
      value_date: pastDate(1),
      amount,
      description: transferDescription(order.order_no),
      bank_reference: bankReference(tag),
    },
  );
  return api<MatchResultDTO>(
    matcher,
    'POST',
    `/api/v1/admin/incoming-transfers/${transfer.transfer_id}/match`,
    { order_id: order.order_id, expected_order_no: order.order_no },
    { idempotent: true },
  );
}
