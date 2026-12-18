import { refusedAsParty } from '@/features/files/evidence';
import { receiptPartyOnly } from '@/features/payouts/view';
import {
  type BuyerRefundRequestView,
  toBuyerRefundRequestView,
} from '@/features/refund-requests/model';
import type {
  AdminPayeeDTO,
  BankAccountAdminDTO,
  CollectionAccountDTO,
  IncomingTransferDetailDTO,
  IncomingTransferDTO,
  LegalPartyDTO,
  PaymentDetailDTO,
  PayoutAdminDTO,
  RefundDTO,
  RefundRequestDetailDTO,
  TransferReturnDTO,
} from '@/lib/api/generated/model';

/**
 * Finans yönetimi görünüm modelleri (WEB-017; saf, birim testli). Ekrana ve istemci bileşenlerine yalnız **izin
 * listesindeki** alanlar gider (Go yeni bir alan eklerse kendiliğinden sızmaz). **Tam IBAN hiçbir yanıtta ve görünüm
 * modelinde yok (BE-129):** Go finans yanıtlarında yalnız kendi maskeli biçimini döndürür (banka hesabı ve hakediş
 * `iban_masked`, havale `sender_iban_masked` / iade hedefi `return.target_iban_masked`, iade `target_iban_masked`, tahsilat
 * hesabı `iban_masked`); web yeniden maskelemez, yalnız bu alanları aktarır. Tam numarayı veren gerekçeli gösterme uçları
 * (`adminReveal…Iban`, Q-27) yalnız `components/iban-reveal.tsx`'ten çağrılır, numara görünüm modeline girmez
 * (`finance-architecture.test.ts`). Dekont adresi hiç okunmaz
 * (kullanımdan kalkan `receipt_url` dahil; BE-127): dekont yalnız ödenmiş hakedişte vardır, adresi tıklanınca denetimli
 * ayrı uçtan alınır (`downloadOrgPayoutReceipt`, fin/pad'e açık). Tutarlar Go'nun kuruş alanlarıdır; burada hesap yok.
 */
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
  | 'evidence_file_state'
  | 'evidence_uploaded_by'
> & {
  /** Alacaklının tarafı olan yönetici: kanıtı Go vermez (BE-229, BE-258 `evidence_downloadable`). */
  evidencePartyOnly: boolean;
};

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
    evidence_file_state: dto.evidence_file_state,
    evidence_uploaded_by: dto.evidence_uploaded_by,
    evidencePartyOnly: refusedAsParty(dto.evidence_file_state, dto.evidence_downloadable),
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
  | 'receipt_file_state'
> & { hasReceipt: boolean; receiptPartyOnly: boolean };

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
    receipt_file_state: dto.receipt_file_state,
    hasReceipt: dto.status === 'paid',
    receiptPartyOnly: receiptPartyOnly(dto),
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
  | 'target_iban_masked'
  | 'receipt_file_state'
>;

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
    target_iban_masked: r.target_iban_masked,
    receipt_file_state: r.receipt_file_state,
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
  | 'receipt_file_state'
  | 'sender_iban_masked'
> & { return?: ReturnView };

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
    receipt_file_state: dto.receipt_file_state,
    sender_iban_masked: dto.sender_iban_masked,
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
  | 'target_iban_masked'
  | 'receipt_file_state'
>;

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
    target_iban_masked: dto.target_iban_masked,
    receipt_file_state: dto.receipt_file_state,
  };
}

/**
 * Alıcının iade talebi, finansın ayrıntısı (`adminGetRefundRequest`; BE-132, WEB-024): alıcı görünümünün alanları
 * (hedef IBAN Go'nun maskeli değeri) + personel alanları (inceleyen, karar veren, açılan iade) + para bağlamı (kalemin
 * şu an iade edebileceği tutar, iadeyi karşılayabilecek ödemeler; Go'nun tutarları, hesap yok) + kabulün açtığı iade
 * (`toRefundView`, maskeli hedef).
 */
export type RefundRequestDetailView = BuyerRefundRequestView &
  Pick<
    RefundRequestDetailDTO,
    'reviewed_by' | 'decided_by' | 'refund_id' | 'line_refundable_amount'
  > & {
    payments: { payment_id: string; available_amount: number }[];
    refund?: RefundView;
  };

export function toRefundRequestDetailView(dto: RefundRequestDetailDTO): RefundRequestDetailView {
  return {
    ...toBuyerRefundRequestView(dto),
    target_iban_masked: dto.target_iban_masked,
    reviewed_by: dto.reviewed_by,
    decided_by: dto.decided_by,
    refund_id: dto.refund_id,
    line_refundable_amount: dto.line_refundable_amount,
    payments: dto.payments.map((p) => ({
      payment_id: p.payment_id,
      available_amount: p.available_amount,
    })),
    refund: dto.refund ? toRefundView(dto.refund) : undefined,
  };
}

export type PaymentDetailView = Omit<PaymentDetailDTO, 'refunds'> & { refunds: RefundView[] };

/** Ödeme ayrıntısı: IBAN taşıyan tek alan iadelerin maskeli hedefi; bölüşüm satırları Go'nun tutarlarıdır. */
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
    evidence_file_state: dto.evidence_file_state,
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
  | 'iban_masked'
>;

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
    iban_masked: dto.iban_masked,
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

/**
 * Alacaklı arama satırı (`adminQueryPayees`, BE-129): kuruluş adı/türü, hukuki tarafın unvanı, durum. Onaylı hesap
 * (maskeli IBAN), vergi ve fatura bilgisi istemciye gitmez; ayrıntı alacaklı sayfasında.
 */
export type PayeeSearchRow = Pick<
  AdminPayeeDTO,
  'payee_id' | 'org_id' | 'org_name' | 'org_kind' | 'status'
> & {
  title: string;
};

export function toPayeeSearchRow(dto: AdminPayeeDTO): PayeeSearchRow {
  return {
    payee_id: dto.payee_id,
    org_id: dto.org_id,
    org_name: dto.org_name,
    org_kind: dto.org_kind,
    status: dto.status,
    title: dto.legal_party.title,
  };
}

/** İmleçli sayfa eşlemesi ortak modülde (`lib/api/pages.ts`; iade talepleri de kullanır, WEB-024). */
export { mappedPage, mapPage } from '@/lib/api/pages';
