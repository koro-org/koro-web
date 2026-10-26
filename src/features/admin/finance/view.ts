import { maskIban } from '@/features/payees/iban';
import type {
  BankAccountAdminDTO,
  CollectionAccountDTO,
  IncomingTransferDetailDTO,
  IncomingTransferDTO,
  LegalPartyDTO,
  PaymentDetailDTO,
  PayoutAdminDTO,
  RefundDTO,
  TransferReturnDTO,
} from '@/lib/api/generated/model';

/**
 * Finans yönetimi görünüm modelleri (WEB-017; saf, birim testli). Ekrana ve istemci bileşenlerine yalnız **izin
 * listesindeki** alanlar gider (Go yeni bir alan eklerse kendiliğinden sızmaz). **Tam IBAN hiçbir görünüm modelinde
 * yok:** Go finans ve platform yöneticisine bazı uçlarda maskesiz alan döndürür (banka hesabı kuyruğu `iban`, hakediş
 * `iban_snapshot`, havale `sender_iban` / iade hedefi `target_iban`, iade `target_iban`, tahsilat hesabı `iban`; okuma
 * Go'da denetlenir). Eşleme sunucu sayfasında ve sonraki sayfaları getiren istemci isteğinde ilk iş olarak çalışır; tam
 * değer yalnız maskeli hâliyle (`maskIban`, Go'nun biçimi) devam eder: HTML'e, RSC yüküne, istemci bileşenine,
 * önbelleğe girmez. Dekont adresi hiç okunmaz (kullanımdan kalkan `receipt_url` dahil; BE-127): dekont yalnız ödenmiş
 * hakedişte vardır, adresi tıklanınca denetimli ayrı uçtan alınır (`downloadOrgPayoutReceipt`, fin/pad'e açık). Tutarlar
 * Go'nun kuruş alanlarıdır; burada hesap yok.
 */
const masked = (iban: string | undefined) => (iban ? maskIban(iban) : undefined);

export type BankAccountAdminRow = Pick<
  BankAccountAdminDTO,
  | 'bank_account_id'
  | 'payee_id'
  | 'org_id'
  | 'status'
  | 'party_title'
  | 'holder_name'
  | 'holder_matches_title'
  | 'bank_name'
  | 'bank_code'
  | 'iban_masked'
  | 'submitted_at'
  | 'submitted_by'
  | 'submitted_by_admin'
  | 'verified_at'
  | 'verified_by'
  | 'approved_at'
  | 'approved_by'
  | 'rejected_at'
  | 'rejected_by'
  | 'rejection_reason'
  | 'revoked_at'
  | 'revoked_by'
  | 'revoke_reason'
  | 'superseded_at'
  | 'superseded_by_id'
>;

export function toBankAccountAdminRow(dto: BankAccountAdminDTO): BankAccountAdminRow {
  return {
    bank_account_id: dto.bank_account_id,
    payee_id: dto.payee_id,
    org_id: dto.org_id,
    status: dto.status,
    party_title: dto.party_title,
    holder_name: dto.holder_name,
    holder_matches_title: dto.holder_matches_title,
    bank_name: dto.bank_name,
    bank_code: dto.bank_code,
    iban_masked: dto.iban_masked,
    submitted_at: dto.submitted_at,
    submitted_by: dto.submitted_by,
    submitted_by_admin: dto.submitted_by_admin,
    verified_at: dto.verified_at,
    verified_by: dto.verified_by,
    approved_at: dto.approved_at,
    approved_by: dto.approved_by,
    rejected_at: dto.rejected_at,
    rejected_by: dto.rejected_by,
    rejection_reason: dto.rejection_reason,
    revoked_at: dto.revoked_at,
    revoked_by: dto.revoked_by,
    revoke_reason: dto.revoke_reason,
    superseded_at: dto.superseded_at,
    superseded_by_id: dto.superseded_by_id,
  };
}

export type PayoutAdminView = Pick<
  PayoutAdminDTO,
  | 'payout_id'
  | 'payee_id'
  | 'org_id'
  | 'bank_account_id'
  | 'status'
  | 'amount'
  | 'currency'
  | 'holder_snapshot'
  | 'iban_masked'
  | 'created_at'
  | 'created_by'
  | 'approved_at'
  | 'approved_by'
  | 'paid_at'
  | 'paid_by'
  | 'bank_reference'
  | 'cancelled_at'
  | 'cancel_reason'
  | 'failure_reason'
  | 'items'
> & { hasReceipt: boolean };

export function toPayoutAdminView(dto: PayoutAdminDTO): PayoutAdminView {
  return {
    payout_id: dto.payout_id,
    payee_id: dto.payee_id,
    org_id: dto.org_id,
    bank_account_id: dto.bank_account_id,
    status: dto.status,
    amount: dto.amount,
    currency: dto.currency,
    holder_snapshot: dto.holder_snapshot,
    iban_masked: dto.iban_masked,
    created_at: dto.created_at,
    created_by: dto.created_by,
    approved_at: dto.approved_at,
    approved_by: dto.approved_by,
    paid_at: dto.paid_at,
    paid_by: dto.paid_by,
    bank_reference: dto.bank_reference,
    cancelled_at: dto.cancelled_at,
    cancel_reason: dto.cancel_reason,
    failure_reason: dto.failure_reason,
    items: dto.items?.map((i) => ({
      line_id: i.line_id,
      order_id: i.order_id,
      order_no: i.order_no,
      amount: i.amount,
    })),
    hasReceipt: dto.status === 'paid',
  };
}

export type ReturnView = Pick<
  TransferReturnDTO,
  | 'reason'
  | 'requested_at'
  | 'requested_by'
  | 'approved_at'
  | 'approved_by'
  | 'returned_at'
  | 'bank_reference'
> & { target_iban_masked?: string };

function toReturnView(r: TransferReturnDTO | undefined): ReturnView | undefined {
  if (!r) return undefined;
  return {
    reason: r.reason,
    requested_at: r.requested_at,
    requested_by: r.requested_by,
    approved_at: r.approved_at,
    approved_by: r.approved_by,
    returned_at: r.returned_at,
    bank_reference: r.bank_reference,
    target_iban_masked: masked(r.target_iban),
  };
}

export type TransferView = Pick<
  IncomingTransferDTO,
  | 'transfer_id'
  | 'collection_account_id'
  | 'status'
  | 'amount'
  | 'currency'
  | 'value_date'
  | 'description'
  | 'bank_reference'
  | 'sender_name'
  | 'entry_method'
  | 'entered_by'
  | 'created_at'
  | 'extracted_order_no'
  | 'matched_at'
  | 'matched_by'
  | 'matched_order_id'
  | 'ignore_reason'
  | 'receipt_file_id'
> & { sender_iban_masked?: string; return?: ReturnView };

export function toTransferView(dto: IncomingTransferDTO): TransferView {
  return {
    transfer_id: dto.transfer_id,
    collection_account_id: dto.collection_account_id,
    status: dto.status,
    amount: dto.amount,
    currency: dto.currency,
    value_date: dto.value_date,
    description: dto.description,
    bank_reference: dto.bank_reference,
    sender_name: dto.sender_name,
    entry_method: dto.entry_method,
    entered_by: dto.entered_by,
    created_at: dto.created_at,
    extracted_order_no: dto.extracted_order_no,
    matched_at: dto.matched_at,
    matched_by: dto.matched_by,
    matched_order_id: dto.matched_order_id,
    ignore_reason: dto.ignore_reason,
    receipt_file_id: dto.receipt_file_id,
    sender_iban_masked: masked(dto.sender_iban),
    return: toReturnView(dto.return),
  };
}

export type TransferDetailView = TransferView & Pick<IncomingTransferDetailDTO, 'suggestions'>;

export function toTransferDetailView(dto: IncomingTransferDetailDTO): TransferDetailView {
  return {
    ...toTransferView(dto),
    suggestions: dto.suggestions.map((s) => ({
      order_id: s.order_id,
      order_no: s.order_no,
      order_status: s.order_status,
      amount_due_amount: s.amount_due_amount,
      match_confidence: s.match_confidence,
    })),
  };
}

export type RefundView = Pick<
  RefundDTO,
  | 'refund_id'
  | 'payment_id'
  | 'order_id'
  | 'order_line_id'
  | 'status'
  | 'amount'
  | 'currency'
  | 'reason'
  | 'reason_note'
  | 'method'
  | 'requested_at'
  | 'requested_by'
  | 'approved_at'
  | 'approved_by'
  | 'rejected_at'
  | 'rejected_by'
  | 'rejection_reason'
  | 'bank_reference'
  | 'completed_at'
  | 'closed_at'
  | 'closed_by'
  | 'cancel_reason'
  | 'failure_reason'
> & { target_iban_masked?: string };

export function toRefundView(dto: RefundDTO): RefundView {
  return {
    refund_id: dto.refund_id,
    payment_id: dto.payment_id,
    order_id: dto.order_id,
    order_line_id: dto.order_line_id,
    status: dto.status,
    amount: dto.amount,
    currency: dto.currency,
    reason: dto.reason,
    reason_note: dto.reason_note,
    method: dto.method,
    requested_at: dto.requested_at,
    requested_by: dto.requested_by,
    approved_at: dto.approved_at,
    approved_by: dto.approved_by,
    rejected_at: dto.rejected_at,
    rejected_by: dto.rejected_by,
    rejection_reason: dto.rejection_reason,
    bank_reference: dto.bank_reference,
    completed_at: dto.completed_at,
    closed_at: dto.closed_at,
    closed_by: dto.closed_by,
    cancel_reason: dto.cancel_reason,
    failure_reason: dto.failure_reason,
    target_iban_masked: masked(dto.target_iban),
  };
}

export type PaymentDetailView = Omit<PaymentDetailDTO, 'refunds'> & { refunds: RefundView[] };

/** Ödeme ayrıntısı: IBAN taşıyan tek alan iadelerin hedefi (eşlenir); bölüşüm satırları Go'nun tutarlarıdır. */
export function toPaymentDetailView(dto: PaymentDetailDTO): PaymentDetailView {
  return {
    payment_id: dto.payment_id,
    order_id: dto.order_id,
    order_no: dto.order_no,
    org_id: dto.org_id,
    provider: dto.provider,
    status: dto.status,
    amount: dto.amount,
    currency: dto.currency,
    refunded_amount: dto.refunded_amount,
    created_at: dto.created_at,
    captured_at: dto.captured_at,
    captured_by: dto.captured_by,
    incoming_transfer_id: dto.incoming_transfer_id,
    evidence_file_id: dto.evidence_file_id,
    splits: dto.splits.map((s) => ({
      split_id: s.split_id,
      order_line_id: s.order_line_id,
      seller_amount: s.seller_amount,
      platform_amount: s.platform_amount,
      status: s.status,
    })),
    refunds: dto.refunds.map(toRefundView),
  };
}

export type CollectionAccountView = Pick<
  CollectionAccountDTO,
  | 'account_id'
  | 'label'
  | 'legal_party_id'
  | 'holder_name'
  | 'bank_name'
  | 'status'
  | 'is_default'
  | 'created_at'
  | 'created_by'
  | 'approved_at'
  | 'approved_by'
  | 'retired_at'
> & { iban_masked: string };

export function toCollectionAccountView(dto: CollectionAccountDTO): CollectionAccountView {
  return {
    account_id: dto.account_id,
    label: dto.label,
    legal_party_id: dto.legal_party_id,
    holder_name: dto.holder_name,
    bank_name: dto.bank_name,
    status: dto.status,
    is_default: dto.is_default,
    created_at: dto.created_at,
    created_by: dto.created_by,
    approved_at: dto.approved_at,
    approved_by: dto.approved_by,
    retired_at: dto.retired_at,
    iban_masked: maskIban(dto.iban),
  };
}

/** Hukuki taraf satırı: yalnız listede gösterilenler (adres, iletişim, vergi numarası, belgeler istemciye gitmez). */
export type PartyRow = Pick<LegalPartyDTO, 'party_id' | 'title' | 'kind' | 'legal_type' | 'status'>;

export function toPartyRow(p: LegalPartyDTO): PartyRow {
  return {
    party_id: p.party_id,
    title: p.title,
    kind: p.kind,
    legal_type: p.legal_type,
    status: p.status,
  };
}

/** İmleçli listenin öğeleri görünüm modeline (sunucuda ilk sayfa). */
export function mapPage<T, V>(
  page: { items: readonly T[]; next_cursor?: string },
  map: (item: T) => V,
): { items: V[]; next_cursor?: string } {
  return { items: page.items.map(map), next_cursor: page.next_cursor };
}

/**
 * `useCursorPages` için sonraki sayfa: Go'nun yanıtı istemcide de önce görünüm modeline çevrilir (tam IBAN bileşen
 * durumuna girmez). Hata yanıtı olduğu gibi döner (`okData` `ApiError`'a çevirir).
 */
export async function mappedPage<T, V>(
  request: Promise<{ status: number; data: unknown }>,
  map: (item: T) => V,
): Promise<{ status: number; data: unknown }> {
  const response = await request;
  if (response.status < 200 || response.status >= 300) return response;
  return {
    status: response.status,
    data: mapPage(response.data as { items: T[]; next_cursor?: string }, map),
  };
}
