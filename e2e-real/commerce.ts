import type { Page } from '@playwright/test';

import type {
  BrowseOfferingsOutputBody,
  CollectionAccountList,
  CreateOrderOutputBody,
  IncomingTransferDTO,
  LegalPartyList,
  MatchResultDTO,
  OrderDTO,
  PaymentInstructionsDTO,
} from '@/lib/api/generated/model';

import { pastDate } from './data';
import { RUN } from './env';
import { api } from './session';

/**
 * Ticaret akışlarının ortak verisi ve API hazırlığı (WEB-060). Demo verisinin Model A teklifi (koro-backend
 * `db/seed/commerce.go`): ana kulübün sattığı, teslimi kulübün işaretlediği, alacaklısı etkin destek paketi; sıfır
 * komisyon, banka havalesiyle Koro'nun tahsilat hesabına (seed'in onaylı varsayılan hesabı). Başlıklar sentetiktir.
 */
export const MODEL_A_OFFERING = 'ÖRNEK Kulüp Destek Paketi';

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
